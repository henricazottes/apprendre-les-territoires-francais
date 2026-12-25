/**
 * Quizz : encodage du lien de partage et tirage déterministe des questions. Module pur.
 *
 * Le lien contient tout : la graine du tirage, écrite en deux mots (« renard-malicieux »), puis
 * la version de format, les territoires (masque de 107 bits), l'indice, les réponses attendues,
 * le mode de réponse et le nombre de questions, en base64url.
 * Un même code produit toujours les mêmes questions. Toute évolution du tirage ajoute
 * une version : le code des anciennes versions reste en place (voir GENERATEURS).
 *
 * La version 1 écrivait tout en base64url, graine de 32 bits comprise : ses liens se lisent toujours.
 */
import { ADJECTIFS, NOMS } from './mots';
import { leurres, melanger, mulberry32, ORDRE_TYPES, parametresValides, tirer, typesDemandes, maxQuestions, type Contexte } from './questions';
import type { Ecran, Indice, ModeReponse, Parametres, TypeCarac } from './types';

export const VERSION = 2;
const NB_BITS = 107;
const OCTETS_MASQUE = Math.ceil(NB_BITS / 8); // 14
const LONGUEUR = 1 + OCTETS_MASQUE + 1 + 1 + 1; // 18 octets, 24 caractères
const LONGUEUR_V1 = LONGUEUR + 4; // la graine suivait, sur 4 octets
/** Nombre de graines qui s'écrivent en deux mots */
export const NB_GRAINES = NOMS.length * ADJECTIFS.length;
const mots = (graine: number) => `${NOMS[Math.floor(graine / ADJECTIFS.length)]}-${ADJECTIFS[graine % ADJECTIFS.length]}`;

const INDICES: Indice[] = ['numero', 'nom', 'chefLieu', 'lieu', 'aleatoire'];
const MODES: ModeReponse[] = ['auto', 'qcm', 'saisie'];

export type Quizz = {
	version: number;
	/** Codes choisis, dans l'ordre canonique */
	territoires: string[];
	params: Parametres;
	graine: number;
};

function base64url(octets: Uint8Array): string {
	let s = '';
	for (const o of octets) s += String.fromCharCode(o);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function depuisBase64url(code: string): Uint8Array | null {
	if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
	try {
		const s = atob(code.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (code.length % 4)) % 4));
		return Uint8Array.from(s, (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
}

/** `codes` : les 107 codes dans l'ordre canonique. La graine est ramenée à l'une de celles qui s'écrivent en deux mots. */
export function encoder(q: Omit<Quizz, 'version'>, codes: string[]): string {
	const o = new Uint8Array(LONGUEUR);
	o[0] = VERSION;
	const choisis = new Set(q.territoires);
	codes.forEach((c, i) => {
		if (choisis.has(c)) o[1 + (i >> 3)] |= 1 << (i & 7);
	});
	let p = 1 + OCTETS_MASQUE;
	o[p++] = INDICES.indexOf(q.params.indice) | (MODES.indexOf(q.params.mode) << 3);
	let bits = q.params.toutesLesAutres ? 16 : 0;
	if (!q.params.toutesLesAutres) ORDRE_TYPES.forEach((t, i) => { if (q.params.reponses.includes(t)) bits |= 1 << i; });
	o[p++] = bits;
	o[p++] = Math.max(1, Math.min(255, q.params.nbQuestions));
	return `${mots((q.graine >>> 0) % NB_GRAINES)}-${base64url(o)}`;
}

/** Renvoie null pour un code illisible, d'une version inconnue, sans territoire ou sans question possible. */
export function decoder(code: string, codes: string[]): Quizz | null {
	// « nom-adjectif-reste » ; les codes de la version 1 n'ont pas de mots
	const m = /^([a-z]+)-([a-z]+)-(.+)$/.exec(code);
	const iNom = m ? NOMS.indexOf(m[1]) : -1, iAdjectif = m ? ADJECTIFS.indexOf(m[2]) : -1;
	if (m && (iNom < 0 || iAdjectif < 0)) return null;
	const o = depuisBase64url(m ? m[3] : code);
	if (!o || !(o[0] in GENERATEURS)) return null;
	// les mots vont avec la version 2, et elle seule
	if ((o[0] === 1) === !!m || o.length !== (m ? LONGUEUR : LONGUEUR_V1)) return null;
	const territoires = codes.filter((_, i) => i < NB_BITS && (o[1 + (i >> 3)] >> (i & 7)) & 1);
	// aucun bit ne doit traîner au-delà du 107e
	for (let i = codes.length; i < OCTETS_MASQUE * 8; i++) if ((o[1 + (i >> 3)] >> (i & 7)) & 1) return null;
	if (!territoires.length) return null;
	let p = 1 + OCTETS_MASQUE;
	const im = o[p++];
	const indice = INDICES[im & 7], mode = MODES[im >> 3];
	if (!indice || !mode) return null;
	const bits = o[p++];
	if (bits > 16 || bits === 0) return null;
	const toutesLesAutres = bits === 16;
	const reponses = toutesLesAutres ? [] : ORDRE_TYPES.filter((_, i) => (bits >> i) & 1);
	const nbQuestions = o[p++];
	const graine = m ? iNom * ADJECTIFS.length + iAdjectif : ((o[p] << 24) | (o[p + 1] << 16) | (o[p + 2] << 8) | o[p + 3]) >>> 0;
	const params: Parametres = { indice, reponses, toutesLesAutres, mode, nbQuestions };
	if (nbQuestions < 1 || !parametresValides(params)) return null;
	return { version: o[0], territoires, params, graine };
}

export const nouvelleGraine = (): number => {
	const a = new Uint32Array(1);
	crypto.getRandomValues(a);
	return a[0] % NB_GRAINES;
};

/** Tirage des versions 1 et 2 (seule l'écriture du lien les distingue). Ne plus modifier : ajouter une version à la place. */
function genererV1(q: Quizz, ctx: Contexte): Ecran[] {
	const hasard = mulberry32(q.graine);
	const p = q.params;
	let reste = Math.min(p.nbQuestions, maxQuestions(q.territoires.length, p));
	const ecrans: Ecran[] = [];
	for (const code of melanger(q.territoires, hasard)) {
		if (reste <= 0) break;
		let indice: TypeCarac;
		if (p.indice !== 'aleatoire') indice = p.indice;
		else {
			const base = p.toutesLesAutres ? [] : p.reponses;
			const libres = ORDRE_TYPES.filter((t) => !base.includes(t));
			indice = tirer(libres.length ? libres : ORDRE_TYPES, hasard);
		}
		const types = typesDemandes(p, indice).slice(0, reste);
		if (!types.length) continue;
		reste -= types.length;
		ecrans.push({
			code,
			indice,
			demandes: types.map((type) => {
				if (type === 'lieu') return { type, mode: 'carte' as const };
				// sans suivi d'apprentissage, le mode Auto reste en QCM
				if (p.mode === 'saisie') return { type, mode: 'saisie' as const };
				return { type, mode: 'qcm' as const, options: leurres(code, type, q.territoires, ctx, hasard) };
			})
		});
	}
	return ecrans;
}

const GENERATEURS: Record<number, (q: Quizz, ctx: Contexte) => Ecran[]> = { 1: genererV1, 2: genererV1 };

export function genererQuestions(q: Quizz, ctx: Contexte): Ecran[] {
	return GENERATEURS[q.version](q, ctx);
}

/** Durée estimée : environ 18 secondes par question, arrondie à la minute. */
export const dureeEstimee = (nbQuestions: number) => Math.max(1, Math.round((nbQuestions * 18) / 60));

export function lienDePartage(origine: string, code: string, prenom: string | null): string {
	return `${origine}/q/${code}${prenom ? `?de=${encodeURIComponent(prenom)}` : ''}`;
}
