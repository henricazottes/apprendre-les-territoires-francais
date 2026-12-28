/**
 * Niveaux : +1 par dizaine de territoires appris au moins une fois, jusqu'au niveau 10 (100 territoires).
 * Les 107 appris, c'est le niveau Max : « Cartographe Légendaire ».
 */
export const TOTAL = 107;
export const PALIERS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 107];

const TITRES = ['Débutant', 'Promeneur', 'Touriste', 'Randonneur', 'Voyageur', 'Explorateur', 'Aventurier', 'Navigateur', 'Géographe', 'Cartographe', 'Grand Cartographe'];
const TITRE_MAX = 'Cartographe Légendaire';

export type Niveau = {
	/** 0 = Débutant (pas encore de niveau) */
	niveau: number;
	titre: string;
	/** « Niveau 1 · Promeneur », « Débutant », « Cartographe Légendaire » */
	libelle: string;
	complet: boolean;
};

export function niveau(appris: number): Niveau {
	const n = Math.max(0, Math.min(10, Math.floor(appris / 10)));
	const complet = appris >= TOTAL;
	const titre = complet ? TITRE_MAX : TITRES[n];
	return { niveau: n, titre, libelle: complet || n === 0 ? titre : `Niveau ${n} · ${titre}`, complet };
}

/** Prochain palier du stepper, ou null quand la France est complète. */
export function prochainPalier(appris: number): { seuil: number; reste: number; libelle: string } | null {
	const seuil = PALIERS.find((p) => p > appris);
	if (seuil === undefined) return null;
	const libelle = seuil === TOTAL ? 'la France complète' : `le niveau ${niveau(seuil).niveau} · ${niveau(seuil).titre}`;
	return { seuil, reste: seuil - appris, libelle };
}

/** Niveau gagné en passant de `avant` à `apres` territoires appris, ou null. */
export function niveauFranchi(avant: number, apres: number): number | null {
	const a = niveau(avant).niveau, b = niveau(apres).niveau;
	return b > a ? b : null;
}
