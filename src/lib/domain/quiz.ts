/**
 * Quizz : écriture du lien de partage et tirage déterministe des questions. Module pur.
 *
 * Le lien contient tout, dans une chaîne de chiffres hexadécimaux (0-9, a-f), de gauche à droite :
 *
 *   chiffres  contenu
 *   1         version du format : 3
 *   8         graine du tirage (32 bits)
 *   1         forme de la sélection des territoires, qui décide du champ suivant :
 *               0  tous les territoires                  → rien
 *               1  tout l'Hexagone (Corse comprise)      → rien
 *               2  tout l'outre-mer                      → rien
 *               3  des régions entières                  → 4 chiffres
 *               4  une sélection à la carte              → 27 chiffres
 *   0, 4, 27  les territoires, selon la forme
 *   1         indice de départ et mode de réponse, fusionnés : indice × 3 + mode (0 à e), avec
 *             indice : 0 numéro, 1 nom, 2 préfecture, 3 lieu, 4 aléatoire
 *             mode   : 0 auto, 1 QCM, 2 saisie libre
 *             Exemples : 1 = numéro en QCM (0 × 3 + 1), c = aléatoire en auto (4 × 3 + 0)
 *   1         réponses attendues : 0 pour « toutes les autres » ; sinon la somme de
 *             1 (numéro), 2 (nom), 4 (préfecture) et 8 (lieu). Exemple : 6 = nom et préfecture
 *   2         nombre de questions (01 à ff)
 *
 * Soit 14 chiffres (formes 0 à 2), 18 (régions) ou 41 (à la carte). Exemples, sans les espaces :
 *
 *   3 9f2c41d7 1          c 0 0a   tout l'Hexagone, indice aléatoire, auto, toutes, 10 questions
 *   3 9f2c41d7 3 2004     1 0 0a   Bretagne et outre-mer, indice numéro, QCM
 *   3 9f2c41d7 4 8000…0   1 0 0a   l'Ain seul (27 chiffres)
 *
 * - Régions (forme 3) : un bit par région, la première à gauche, dans l'ordre ARA, BFC, BRE, CVL,
 *   COR, GES, HDF, IDF, NOR, NAQ, OCC, PDL, PAC, puis l'outre-mer. 4 chiffres font 16 bits : les
 *   deux derniers restent à 0. La Bretagne est le 3e bit (2000), l'outre-mer le 14e (0004).
 * - À la carte (forme 4) : un bit par territoire, dans l'ordre canonique des 107 codes (01, 02, …
 *   95, puis l'outre-mer), le premier à gauche. 27 chiffres font 108 bits : le dernier reste à 0.
 * - Le lien écrit toujours la forme la plus courte qui dit exactement la sélection.
 *
 * Un même code produit toujours les mêmes questions. Toute évolution du tirage ou du format
 * ajoute une version : le code des anciennes versions reste en place (voir GENERATEURS).
 *
 * Les anciens liens se lisent toujours : version 1 (tout en base64url) et version 2 (la graine
 * en deux mots, « renard-malicieux », puis le reste en base64url).
 */
import { ADJECTIFS, NOMS } from './mots';
import { leurres, melanger, mulberry32, ORDRE_TYPES, parametresValides, tirer, typesDemandes, maxQuestions, type Contexte } from './questions';
import type { Ecran, Indice, ModeReponse, Parametres, TypeCarac } from './types';

export const VERSION = 3;
const NB_BITS = 107;
/** Chiffres hexadécimaux de la graine, et du champ des territoires selon la forme de la sélection */
const HEXA_GRAINE = 8;
const FORME = { tous: 0, hexagone: 1, outreMer: 2, regions: 3, carte: 4 } as const;
const HEXA_TERRITOIRES = [0, 0, 0, 4, Math.ceil(NB_BITS / 4)]; // 27 à la carte
// versions 1 et 2 : des octets en base64url
const OCTETS_MASQUE = Math.ceil(NB_BITS / 8); // 14
const LONGUEUR_V2 = 1 + OCTETS_MASQUE + 1 + 1 + 1; // 18 octets
const LONGUEUR_V1 = LONGUEUR_V2 + 4; // la graine suivait, sur 4 octets

const INDICES: Indice[] = ['numero', 'nom', 'chefLieu', 'lieu', 'aleatoire'];
const MODES: ModeReponse[] = ['auto', 'qcm', 'saisie'];

export type Quizz = {
	version: number;
	/** Codes choisis, dans l'ordre canonique */
	territoires: string[];
	params: Parametres;
	graine: number;
};

function depuisBase64url(code: string): Uint8Array | null {
	if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
	try {
		const s = atob(code.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (code.length % 4)) % 4));
		return Uint8Array.from(s, (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
}

const hexa = (n: number, chiffres: number) => n.toString(16).padStart(chiffres, '0');

/** Un bit par élément, le premier à gauche, écrit sur `chiffres` chiffres hexadécimaux. */
function masque(coches: boolean[], chiffres: number): string {
	let s = '';
	for (let i = 0; i < chiffres * 4; i += 4) {
		let chiffre = 0;
		for (let b = 0; b < 4; b++) if (coches[i + b]) chiffre |= 8 >> b;
		s += hexa(chiffre, 1);
	}
	return s;
}
/** L'inverse : les bits d'un masque, ou null s'il en traîne au-delà du `nombre`-ième. */
function bits(champ: string, nombre: number): boolean[] | null {
	const coche = (i: number) => ((parseInt(champ[i >> 2], 16) >> (3 - (i & 3))) & 1) === 1;
	for (let i = nombre; i < champ.length * 4; i++) if (coche(i)) return null;
	return Array.from({ length: nombre }, (_, i) => coche(i));
}

/** Forme la plus courte qui dit exactement la sélection, et son champ. */
function ecrireTerritoires(territoires: string[], codes: string[], regions: string[][]): string {
	const choisis = new Set(territoires);
	const entieres = regions.map((r) => r.every((c) => choisis.has(c)));
	const nb = codes.filter((c) => choisis.has(c)).length;
	const hexagone = entieres.slice(0, -1), outreMer = entieres[entieres.length - 1];
	if (nb === codes.length) return hexa(FORME.tous, 1);
	// la sélection n'est faite que de régions entières
	if (nb === regions.reduce((n, r, i) => n + (entieres[i] ? r.length : 0), 0)) {
		if (hexagone.every(Boolean) && !outreMer) return hexa(FORME.hexagone, 1);
		if (outreMer && !hexagone.some(Boolean)) return hexa(FORME.outreMer, 1);
		return hexa(FORME.regions, 1) + masque(entieres, HEXA_TERRITOIRES[FORME.regions]);
	}
	return hexa(FORME.carte, 1) + masque(codes.map((c) => choisis.has(c)), HEXA_TERRITOIRES[FORME.carte]);
}

/**
 * `codes` : les 107 codes dans l'ordre canonique. `regions` : les territoires des 13 régions
 * puis de l'outre-mer, dans l'ordre figé des liens.
 */
export function encoder(q: Omit<Quizz, 'version'>, codes: string[], regions: string[][]): string {
	const p = q.params;
	let reponses = 0;
	if (!p.toutesLesAutres) ORDRE_TYPES.forEach((t, i) => { if (p.reponses.includes(t)) reponses |= 1 << i; });
	return (
		hexa(VERSION, 1) + hexa(q.graine >>> 0, HEXA_GRAINE) + ecrireTerritoires(q.territoires, codes, regions) +
		hexa(INDICES.indexOf(p.indice) * MODES.length + MODES.indexOf(p.mode), 1) + hexa(reponses, 1) + hexa(Math.max(1, Math.min(255, p.nbQuestions)), 2)
	);
}

/** Renvoie null pour un code illisible, d'une version inconnue, sans territoire ou sans question possible. */
export function decoder(code: string, codes: string[], regions: string[][]): Quizz | null {
	if (!/^[0-9a-f]+$/.test(code)) return decoderAncien(code, codes);
	if (parseInt(code[0], 16) !== VERSION) return null;
	const forme = parseInt(code[1 + HEXA_GRAINE] ?? '', 16);
	if (!(forme in HEXA_TERRITOIRES) || code.length !== 1 + HEXA_GRAINE + 1 + HEXA_TERRITOIRES[forme] + 4) return null;
	let p = 1;
	const lire = (chiffres: number) => code.slice(p, (p += chiffres));
	const graine = parseInt(lire(HEXA_GRAINE), 16);
	p++;
	const champ = lire(HEXA_TERRITOIRES[forme]);
	let choisis: Set<string>;
	if (forme === FORME.carte) {
		const coches = bits(champ, codes.length);
		if (!coches) return null;
		choisis = new Set(codes.filter((_, i) => coches[i]));
	} else {
		const dernier = regions.length - 1;
		const coches = forme === FORME.regions ? bits(champ, regions.length) : regions.map((_, i) => forme === FORME.tous || (forme === FORME.outreMer) === (i === dernier));
		if (!coches) return null;
		choisis = new Set(regions.flatMap((r, i) => (coches[i] ? r : [])));
	}
	const territoires = codes.filter((c) => choisis.has(c));
	// indice × 3 + mode : « f » dépasse les 15 combinaisons
	const fusion = parseInt(lire(1), 16);
	const indice = INDICES[Math.floor(fusion / MODES.length)], mode = MODES[fusion % MODES.length];
	const reponses = parseInt(lire(1), 16);
	const nbQuestions = parseInt(lire(2), 16);
	if (!territoires.length || !indice || !mode || nbQuestions < 1) return null;
	const toutesLesAutres = reponses === 0;
	const params: Parametres = { indice, reponses: toutesLesAutres ? [] : ORDRE_TYPES.filter((_, i) => (reponses >> i) & 1), toutesLesAutres, mode, nbQuestions };
	if (!parametresValides(params)) return null;
	return { version: VERSION, territoires, params, graine };
}

/** Versions 1 et 2 : des octets en base64url, précédés de la graine en deux mots pour la version 2. */
function decoderAncien(code: string, codes: string[]): Quizz | null {
	// « nom-adjectif-reste » ; les codes de la version 1 n'ont pas de mots
	const m = /^([a-z]+)-([a-z]+)-(.+)$/.exec(code);
	const iNom = m ? NOMS.indexOf(m[1]) : -1, iAdjectif = m ? ADJECTIFS.indexOf(m[2]) : -1;
	if (m && (iNom < 0 || iAdjectif < 0)) return null;
	const o = depuisBase64url(m ? m[3] : code);
	if (!o || (o[0] !== 1 && o[0] !== 2)) return null;
	// les mots vont avec la version 2, et elle seule
	if ((o[0] === 1) === !!m || o.length !== (m ? LONGUEUR_V2 : LONGUEUR_V1)) return null;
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
	return a[0];
};

/** Tirage des versions 1 à 3 (seule l'écriture du lien les distingue). Ne plus modifier : ajouter une version à la place. */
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

const GENERATEURS: Record<number, (q: Quizz, ctx: Contexte) => Ecran[]> = { 1: genererV1, 2: genererV1, 3: genererV1 };

export function genererQuestions(q: Quizz, ctx: Contexte): Ecran[] {
	return GENERATEURS[q.version](q, ctx);
}

/** Durée estimée : environ 18 secondes par question, arrondie à la minute. */
export const dureeEstimee = (nbQuestions: number) => Math.max(1, Math.round((nbQuestions * 18) / 60));

export function lienDePartage(origine: string, code: string, prenom: string | null): string {
	return `${origine}/q/${code}${prenom ? `?de=${encodeURIComponent(prenom)}` : ''}`;
}
