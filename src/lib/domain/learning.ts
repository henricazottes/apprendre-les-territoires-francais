/**
 * Règles d'apprentissage : statuts d'une caractéristique, d'un territoire, d'une région.
 * Module pur. Seul l'Entraînement appelle `appliquerReponse`.
 */
import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import type { Caracteristique, Statut, StatutTerritoire, TypeCarac } from './types';

export const TOUS_LES_TYPES: TypeCarac[] = ['numero', 'nom', 'chefLieu', 'lieu'];
/** Bonnes réponses d'affilée pour apprendre, et pour revenir d'un oubli. */
export const SERIE_APPRIS = 3;
export const SERIE_RETOUR = 2;

const planificateur = fsrs({ enable_fuzz: false, enable_short_term: false });

export const cle = (code: string, type: TypeCarac) => `${code}|${type}`;
export type Caracs = Map<string, Caracteristique>;
export const indexer = (liste: Caracteristique[]): Caracs => new Map(liste.map((c) => [cle(c.code, c.type), c]));

export type Transition = {
	avant: Statut | null;
	apres: Statut;
	/** La caractéristique vient de passer à « appris » */
	apprise: boolean;
};

/**
 * Applique une réponse (juste ou fausse) à une caractéristique.
 * `actuelle` vaut undefined quand elle n'a jamais été posée.
 */
export function appliquerReponse(
	actuelle: Caracteristique | undefined,
	code: string,
	type: TypeCarac,
	juste: boolean,
	session: string,
	maintenant: Date
): { carac: Caracteristique; transition: Transition } {
	const c: Caracteristique = actuelle
		? { ...actuelle }
		: { code, type, statut: 'enCours', serie: 0, derniereSession: '', fsrs: null, apprisLe: null };
	const avant = actuelle ? actuelle.statut : null;
	c.derniereSession = session;

	if (c.statut === 'appris') {
		const carte = c.fsrs ?? createEmptyCard(maintenant);
		if (juste) {
			c.fsrs = planificateur.next(carte, maintenant, Rating.Good).card;
			c.serie += 1;
		} else {
			c.fsrs = planificateur.next(carte, maintenant, Rating.Again).card;
			c.statut = 'oublie';
			c.serie = 0;
		}
	} else if (!juste) {
		// une erreur remet la série à zéro, en cours d'apprentissage comme après un oubli
		c.serie = 0;
	} else {
		c.serie += 1;
		const seuil = c.statut === 'oublie' ? SERIE_RETOUR : SERIE_APPRIS;
		if (c.serie >= seuil) {
			const carte = c.fsrs ?? createEmptyCard(maintenant);
			c.fsrs = planificateur.next(carte, maintenant, Rating.Good).card;
			c.statut = 'appris';
			c.serie = 0;
			c.apprisLe = c.apprisLe ?? maintenant.toISOString();
		}
	}
	return { carac: c, transition: { avant, apres: c.statut, apprise: c.statut === 'appris' && avant !== 'appris' } };
}

/** Date de la prochaine révision FSRS, ou null. */
export function echeance(c: Caracteristique): Date | null {
	return c.fsrs ? new Date((c.fsrs as Card).due) : null;
}

export function estDue(c: Caracteristique, maintenant: Date): boolean {
	const e = echeance(c);
	return c.statut === 'appris' && e !== null && e.getTime() <= maintenant.getTime();
}

/** Probabilité de rappel dans `jours` jours (0 à 1), ou null sans carte FSRS. */
export function rappel(c: Caracteristique | undefined, maintenant: Date, jours = 7): number | null {
	if (!c || !c.fsrs) return null;
	const date = new Date(maintenant.getTime() + jours * 86_400_000);
	return planificateur.retrievability(c.fsrs, date);
}

/** Appris si les quatre caractéristiques le sont ; oublié si l'une l'est ; en cours si l'une a été posée. */
export function statutTerritoire(code: string, caracs: Caracs): StatutTerritoire {
	const lignes = TOUS_LES_TYPES.map((t) => caracs.get(cle(code, t)));
	if (lignes.some((l) => l?.statut === 'oublie')) return 'oublie';
	if (lignes.every((l) => l?.statut === 'appris')) return 'appris';
	if (lignes.some((l) => l)) return 'enCours';
	return 'nouveau';
}

export const territoireAppris = (code: string, caracs: Caracs) => statutTerritoire(code, caracs) === 'appris';

/** Une région est complète quand tous ses territoires sont appris. */
export function regionComplete(codes: string[], caracs: Caracs): boolean {
	return codes.length > 0 && codes.every((c) => territoireAppris(c, caracs));
}

/** Part des caractéristiques apprises (0 à 1) sur un ensemble de territoires. */
export function partApprise(codes: string[], caracs: Caracs): number {
	if (!codes.length) return 0;
	let n = 0;
	for (const code of codes) for (const t of TOUS_LES_TYPES) if (caracs.get(cle(code, t))?.statut === 'appris') n++;
	return n / (codes.length * TOUS_LES_TYPES.length);
}

export function oubliees(caracs: Caracs): Caracteristique[] {
	return [...caracs.values()].filter((c) => c.statut === 'oublie');
}

/**
 * Lot suivant du mode histoire ou custom.
 * `perimetre` : territoires visés, dans l'ordre d'arrivée. Renvoie les codes à débloquer
 * (vide s'il n'y a rien à débloquer pour l'instant).
 */
export function lotSuivant(
	perimetre: string[],
	debloques: string[],
	lot: string[],
	caracs: Caracs,
	tailleLot: number,
	seuil: number
): string[] {
	const ouverts = new Set(debloques);
	const fermes = perimetre.filter((c) => !ouverts.has(c));
	if (!fermes.length) return [];
	const dejaLa = perimetre.filter((c) => ouverts.has(c));
	if (dejaLa.length) {
		const lotIci = lot.filter((c) => perimetre.includes(c));
		const reference = lotIci.length ? lotIci : dejaLa;
		if (partApprise(reference, caracs) < seuil) return [];
	}
	return fermes.slice(0, Math.max(1, tailleLot));
}
