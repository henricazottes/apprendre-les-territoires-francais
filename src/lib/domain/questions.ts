/**
 * Briques communes à l'Entraînement et au Quizz : hasard reproductible, leurres de QCM,
 * types demandés selon les paramètres. Module pur.
 *
 * ⚠ Le Quizz rejoue un lien à l'identique : toute modification de `mulberry32`, `melanger`,
 * `tirer` ou `leurres` change les questions d'un lien existant et impose une nouvelle
 * version de format dans quiz.ts.
 */
import { TYPES, type Parametres, type TypeCarac } from './types';

export type Hasard = () => number;

export function mulberry32(graine: number): Hasard {
	let a = graine >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function melanger<T>(liste: readonly T[], hasard: Hasard): T[] {
	const a = liste.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(hasard() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

export const tirer = <T>(liste: readonly T[], hasard: Hasard): T => liste[Math.floor(hasard() * liste.length)];

/** Ce que la logique a besoin de savoir des territoires. */
export type Contexte = {
	/** Les 107 codes, dans l'ordre canonique */
	codes: string[];
	voisins: (code: string) => string[];
	valeur: (code: string, type: TypeCarac) => string;
};

export const ORDRE_TYPES: TypeCarac[] = ['numero', 'nom', 'chefLieu', 'lieu'];

/** Types que les paramètres permettent de demander, tous indices confondus. */
export function typesPossibles(p: Parametres): TypeCarac[] {
	const base = p.toutesLesAutres ? ORDRE_TYPES : p.reponses;
	return TYPES.filter((t) => base.includes(t) && (p.indice === 'aleatoire' || t !== p.indice));
}

/** Types demandés sur un écran dont l'indice est connu, dans l'ordre d'affichage. */
export function typesDemandes(p: Parametres, indice: TypeCarac): TypeCarac[] {
	const base = p.toutesLesAutres ? ORDRE_TYPES : p.reponses;
	return TYPES.filter((t) => base.includes(t) && t !== indice);
}

/** Réponses attendues par territoire : sert au maximum de questions. */
export function reponsesParTerritoire(p: Parametres): number {
	if (p.toutesLesAutres) return 3;
	const n = p.reponses.filter((t) => p.indice === 'aleatoire' || t !== p.indice).length;
	return p.indice === 'aleatoire' ? Math.min(n, 3) : n;
}

export const maxQuestions = (nbTerritoires: number, p: Parametres) => nbTerritoires * reponsesParTerritoire(p);

/** Les paramètres permettent-ils de poser au moins une question ? */
export const parametresValides = (p: Parametres) => reponsesParTerritoire(p) > 0;

/**
 * Propositions d'un QCM : le bon territoire et trois leurres, mélangés.
 * Les leurres viennent d'abord des voisins et des numéros proches, puis des territoires
 * en jeu, enfin de tous les autres. Deux propositions n'affichent jamais la même valeur.
 */
export function leurres(code: string, type: TypeCarac, enJeu: readonly string[], ctx: Contexte, hasard: Hasard): string[] {
	const i = ctx.codes.indexOf(code);
	const proches = [...ctx.voisins(code)];
	for (let d = 1; d <= 3; d++) {
		if (ctx.codes[i - d]) proches.push(ctx.codes[i - d]);
		if (ctx.codes[i + d]) proches.push(ctx.codes[i + d]);
	}
	const choisis = [code];
	const vus = new Set([ctx.valeur(code, type)]);
	for (const source of [proches, enJeu, ctx.codes]) {
		for (const c of melanger([...new Set(source)], hasard)) {
			if (choisis.length >= 4) break;
			const v = ctx.valeur(c, type);
			if (vus.has(v)) continue;
			vus.add(v);
			choisis.push(c);
		}
	}
	return melanger(choisis, hasard);
}

/** Écarte deux écrans consécutifs sur le même territoire, quand c'est possible. */
export function espacer<T extends { code: string }>(ecrans: T[]): T[] {
	const a = ecrans.slice();
	for (let i = 1; i < a.length; i++) {
		if (a[i].code !== a[i - 1].code) continue;
		let j = a.findIndex((e, k) => k > i && e.code !== a[i].code && (k + 1 >= a.length || a[k + 1].code !== a[i].code));
		if (j < 0) j = a.findIndex((e, k) => k < i - 1 && e.code !== a[i].code && a[k + 1].code !== a[i].code && (k === 0 || a[k - 1].code !== a[i].code));
		if (j >= 0) [a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}
