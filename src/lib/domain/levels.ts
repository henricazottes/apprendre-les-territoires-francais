/** Niveaux : +1 par dizaine de territoires appris au moins une fois. */
export const TOTAL = 107;
export const PALIERS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 107];

const TITRES = ['Débutant', 'Promeneur', 'Touriste', 'Randonneur', 'Voyageur', 'Explorateur', 'Aventurier', 'Navigateur', 'Géographe', 'Cartographe', 'Niveau Max'];

export type Niveau = {
	/** 0 = Débutant (pas encore de niveau) */
	niveau: number;
	titre: string;
	/** « Niveau 1 · Promeneur », « Débutant », « Niveau Max » */
	libelle: string;
	complet: boolean;
};

export function niveau(appris: number): Niveau {
	const n = Math.max(0, Math.min(10, Math.floor(appris / 10)));
	const titre = TITRES[n];
	return {
		niveau: n,
		titre,
		libelle: n === 0 || n === 10 ? titre : `Niveau ${n} · ${titre}`,
		complet: appris >= TOTAL
	};
}

/** Prochain palier du stepper, ou null quand la France est complète. */
export function prochainPalier(appris: number): { seuil: number; reste: number; libelle: string } | null {
	const seuil = PALIERS.find((p) => p > appris);
	if (seuil === undefined) return null;
	const libelle = seuil === TOTAL ? 'la France complète' : `le niveau ${niveau(seuil).niveau === 10 ? 'Max' : `${niveau(seuil).niveau} · ${niveau(seuil).titre}`}`;
	return { seuil, reste: seuil - appris, libelle };
}

/** Niveau gagné en passant de `avant` à `apres` territoires appris, ou null. */
export function niveauFranchi(avant: number, apres: number): number | null {
	const a = niveau(avant).niveau, b = niveau(apres).niveau;
	return b > a ? b : null;
}
