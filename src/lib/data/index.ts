import territoiresJson from './territoires.json';
import regionsJson from './regions.json';
import tracesJson from './traces.json';
import type { Region, Territoire, TypeCarac } from '#lib/domain/types.ts';

export type BBox = [number, number, number, number]; // x0, y0, x1, y1
export type Trace = { d: string; bb: BBox; c: [number, number]; pref: [number, number] };

export const TRACES = tracesJson as unknown as {
	hexagone: BBox;
	monde: BBox;
	projection: { a: number; b: number; c: number; d: number };
	territoires: Record<string, Trace>;
	regions: Record<string, { d: string; bb: BBox; c: [number, number] }>;
	fond: { voisins: string; monde: string };
};

/** Tri des codes : 2A et 2B entre 19 et 21, l'outre-mer à la fin. */
export function cleDeTri(code: string): number {
	if (code === '2A') return 20;
	if (code === '2B') return 20.5;
	return Number(code);
}

export const TERRITOIRES: Territoire[] = (territoiresJson as unknown as Omit<Territoire, 'centre'>[])
	.map((t) => ({ ...t, centre: TRACES.territoires[t.code]?.c ?? [0, 0] }))
	.sort((a, b) => cleDeTri(a.code) - cleDeTri(b.code));

/** Ordre canonique des 107 codes. Il fixe le masque des liens de quizz : ne jamais le changer. */
export const CODES: string[] = TERRITOIRES.map((t) => t.code);

const index = new Map(TERRITOIRES.map((t) => [t.code, t]));
export function territoire(code: string): Territoire {
	const t = index.get(code);
	if (!t) throw new Error(`Territoire inconnu : ${code}`);
	return t;
}
export const existe = (code: string) => index.has(code);

export const REGIONS = regionsJson as Region[];
const indexRegions = new Map(REGIONS.map((r) => [r.code, r]));
export function region(code: string): Region {
	const r = indexRegions.get(code);
	if (!r) throw new Error(`Région inconnue : ${code}`);
	return r;
}

/** Les 11 territoires d'outre-mer, dans l'ordre des tuiles des maquettes. */
export const OUTRE_MER: string[] = region('OM').territoires;
export const HEXAGONE: string[] = CODES.filter((c) => !OUTRE_MER.includes(c));
export const estOutreMer = (code: string) => territoire(code).region === 'OM';
export const PETITE_COURONNE = ['75', '92', '93', '94'];
/**
 * Les 13 régions puis l'outre-mer, avec leurs territoires. Cet ordre fixe le masque des régions
 * dans les liens de quizz : ne jamais le changer.
 */
export const REGIONS_LIEN: string[][] = REGIONS.map((r) => r.territoires);

/** Couleur d'un territoire sur les cartes par région (les collectivités d'outre-mer ont la leur). */
const DROM = new Set(['971', '972', '973', '974', '976']);
export function couleurRegion(code: string): string {
	const t = territoire(code);
	if (t.region === 'OM' && !DROM.has(code)) return '#CDB4DB';
	return region(t.region).couleur;
}

/** Valeur d'une caractéristique, telle qu'elle s'affiche. */
export function valeur(code: string, type: TypeCarac): string {
	const t = territoire(code);
	return type === 'numero' ? t.code : type === 'nom' ? t.nom : type === 'chefLieu' ? t.chefLieu : t.code;
}

/** Libellé d'un type pour un territoire donné : « Préfecture » ou « Chef-lieu » selon le cas. */
export function libelleType(type: TypeCarac, code?: string): string {
	if (type === 'numero') return 'Numéro';
	if (type === 'nom') return 'Nom';
	if (type === 'lieu') return 'Lieu';
	return code ? territoire(code).libelleChefLieu : 'Préfecture';
}

export function unionBBox(codes: string[]): BBox {
	let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
	for (const c of codes) {
		const bb = TRACES.territoires[c]?.bb;
		if (!bb) continue;
		x0 = Math.min(x0, bb[0]); y0 = Math.min(y0, bb[1]); x1 = Math.max(x1, bb[2]); y1 = Math.max(y1, bb[3]);
	}
	return [x0, y0, x1, y1];
}

// Forme « de + article » des noms, pour les phrases de correction (« la préfecture de l'Indre-et-Loire »)
const AVEC_DU = '14 15 18 25 29 30 32 39 41 45 46 47 49 56 59 62 63 67 68 69 81 82 83 84 90 94 95';
const AVEC_DES = '04 05 06 08 13 22 40 64 65 66 78 79 88 92';
const AVEC_DE = '75 974 975 976 977 978 986';
const articles = new Map<string, string>([
	...AVEC_DU.split(' ').map((c) => [c, 'du '] as [string, string]),
	...AVEC_DES.split(' ').map((c) => [c, 'des '] as [string, string]),
	...AVEC_DE.split(' ').map((c) => [c, 'de '] as [string, string])
]);

/** « de l'Ain », « du Finistère », « des Vosges », « de la Corrèze », « de Paris ». */
export function deTerritoire(code: string): string {
	const nom = territoire(code).nom;
	const article = articles.get(code) ?? (/^[AEIOUYÉÈHÎ]/i.test(nom) && !/^Haut/.test(nom) ? "de l'" : 'de la ');
	return article + nom;
}
