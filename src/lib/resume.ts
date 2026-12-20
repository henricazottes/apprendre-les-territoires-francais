/** Petites phrases décrivant un quizz : territoires, paramètres, erreurs. */
import { CODES, REGIONS, cleDeTri, existe, estOutreMer, libelleType, territoire, valeur } from '#lib/data/index.ts';
import type { Indice, Parametres, SessionTerminee } from '#lib/domain/types.ts';

/**
 * « Bretagne, Normandie, Guadeloupe et Martinique » : les régions entières par leur nom,
 * le reste territoire par territoire (par numéro en version courte).
 */
export function resumeTerritoires(codes: string[], court = false): string {
	const choisis = new Set(codes);
	if (CODES.every((c) => choisis.has(c))) return 'France entière';
	const morceaux: string[] = [];
	const restants = new Set(codes);
	for (const r of REGIONS) {
		if (r.territoires.every((c) => choisis.has(c))) {
			morceaux.push(r.code === 'OM' ? "tout l'outre-mer" : r.nom);
			for (const c of r.territoires) restants.delete(c);
		}
	}
	const isoles = [...restants].sort((a, b) => cleDeTri(a) - cleDeTri(b));
	if (morceaux.length + isoles.length > 7) return `${codes.length} territoires`;
	morceaux.push(...isoles.map((c) => (court ? c : territoire(c).nom)));
	if (court || morceaux.length < 2) return morceaux.join(', ');
	return `${morceaux.slice(0, -1).join(', ')} et ${morceaux[morceaux.length - 1]}`;
}

const INDICES: Record<Indice, string> = { aleatoire: 'aléatoire', numero: 'numéro', nom: 'nom', chefLieu: 'préfecture', lieu: 'lieu' };
export const departIndice = (i: Indice) => `départ ${INDICES[i]}`;
export const pastilleIndice = (i: Indice) => (i === 'aleatoire' ? 'Indice aléatoire' : `Indice : ${INDICES[i]}`);

export const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
export const resumeParametres = (nbTerritoires: number, p: Parametres) => `${pluriel(nbTerritoires, 'territoire', 'territoires')} · ${departIndice(p.indice)} · ${pluriel(p.nbQuestions, 'question', 'questions')}`;

/** « d'Héloïse », « de Marc ». */
export const dePrenom = (prenom: string) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(prenom.trim()) ? `d'${prenom.trim()}` : `de ${prenom.trim()}`);

export type ARevoir = { etiquette: string; depart: string; dit: string | null; bon: string; precision: string | null; pasLe: string | null };

/** Une ligne « À revoir » : « Rennes : vous avez dit 22, c'est 35 (Ille-et-Vilaine) ». */
export function aRevoir(e: NonNullable<SessionTerminee['quizz']>['erreurs'][number]): ARevoir {
	const t = territoire(e.code);
	const depart = e.indice === 'lieu' ? 'Sur la carte' : valeur(e.code, e.indice);
	if (e.type === 'lieu') {
		return { etiquette: 'Lieu', depart, dit: null, bon: `${t.code} ${t.nom}`, precision: null, pasLe: e.valeur && existe(e.valeur) ? e.valeur : null };
	}
	// QCM : la valeur est le code du territoire choisi ; saisie : le texte tapé
	const dit = e.valeur === null ? null : e.type !== 'numero' && existe(e.valeur) ? valeur(e.valeur, e.type) : e.valeur;
	return {
		etiquette: libelleType(e.type, e.code),
		depart,
		dit,
		bon: valeur(e.code, e.type),
		precision: e.type === 'numero' && e.indice !== 'nom' ? t.nom : null,
		pasLe: null
	};
}

export { estOutreMer };
