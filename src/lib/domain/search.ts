/**
 * Recherche de l'Explorer et saisie libre : une même comparaison approximative.
 * Module pur : il reçoit la liste des territoires, il ne la connaît pas.
 */
import type { Territoire, TypeCarac } from './types';

/** Minuscules, sans accents ; tirets et apostrophes en espaces ; « st » et « saint » confondus. */
export function normaliser(s: string): string {
	return s
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/œ/g, 'oe')
		.replace(/[-'’`.]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/\bste\b/g, 'sainte')
		.replace(/\bst\b/g, 'saint');
}

/** Numéro tel qu'il s'écrit : « 1 » vaut « 01 », « 2a » vaut « 2A ». */
export function normaliserNumero(s: string): string {
	const v = s.trim().toUpperCase().replace(/\s+/g, '');
	return /^\d$/.test(v) ? '0' + v : v;
}

export function levenshtein(a: string, b: string): number {
	if (a === b) return 0;
	if (!a.length) return b.length;
	if (!b.length) return a.length;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		prev = cur;
	}
	return prev[b.length];
}

/** Fautes tolérées : 1 jusqu'à 8 lettres, 2 au-delà. */
export function tolerance(attenduNormalise: string): number {
	return attenduNormalise.replace(/ /g, '').length <= 8 ? 1 : 2;
}

/** Distance entre une saisie et une valeur attendue, ou null si elle dépasse la tolérance. */
export function compare(saisie: string, attendu: string): number | null {
	const a = normaliser(saisie), b = normaliser(attendu);
	if (!a) return null;
	const d = levenshtein(a, b);
	return d <= tolerance(b) ? d : null;
}

function valeurs(t: Territoire, type: TypeCarac): string[] {
	if (type === 'nom') return [t.nom];
	if (type === 'chefLieu') return [t.chefLieu, ...(t.alias ?? [])];
	return [t.code];
}

function distance(saisie: string, t: Territoire, type: TypeCarac): number | null {
	let best: number | null = null;
	for (const v of valeurs(t, type)) {
		const d = compare(saisie, v);
		if (d !== null && (best === null || d < best)) best = d;
	}
	return best;
}

export type Evaluation = {
	juste: boolean;
	/** Territoire que la saisie désigne (le bon si la réponse est juste), ou null */
	reconnu: string | null;
};

/**
 * Évalue une saisie libre pour la caractéristique `type` du territoire `cible`.
 * Une saisie aussi proche d'un autre territoire que du bon est fausse.
 */
export function evaluerSaisie(type: TypeCarac, saisie: string, cible: Territoire, tous: Territoire[]): Evaluation {
	if (!saisie.trim()) return { juste: false, reconnu: null };
	if (type === 'numero' || type === 'lieu') {
		const n = normaliserNumero(saisie);
		const t = tous.find((x) => x.code === n);
		return { juste: n === cible.code, reconnu: t ? t.code : null };
	}
	const dCible = distance(saisie, cible, type);
	let autre: { code: string; d: number } | null = null;
	for (const t of tous) {
		if (t.code === cible.code) continue;
		// deux territoires peuvent porter la même valeur : elle reste juste pour la cible
		if (valeurs(t, type).some((v) => valeurs(cible, type).some((c) => normaliser(c) === normaliser(v)))) continue;
		const d = distance(saisie, t, type);
		if (d !== null && (autre === null || d < autre.d)) autre = { code: t.code, d };
	}
	if (dCible !== null && (autre === null || dCible < autre.d)) return { juste: true, reconnu: cible.code };
	return { juste: false, reconnu: autre ? autre.code : null };
}

export type Resultat = {
	territoire: Territoire;
	/** Champ qui a fait remonter le résultat, et portion à surligner dans le nom */
	champ: 'numero' | 'nom' | 'chefLieu';
	surlignage: [number, number] | null;
};

/** Position, dans le texte d'origine, d'une portion trouvée dans sa forme sans accents. */
function surligner(texte: string, q: string): [number, number] | null {
	const plat = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-'’]/g, ' ');
	if (plat.length !== texte.length) return null;
	const i = plat.indexOf(q);
	return i < 0 ? null : [i, i + q.length];
}

/**
 * Recherche par numéro, nom ou chef-lieu, dès le premier caractère.
 * Ordre : numéro exact, début du nom, début du chef-lieu, texte contenu, puis approximations.
 */
export function chercher(requete: string, tous: Territoire[], max = 8): Resultat[] {
	const q = normaliser(requete);
	if (!q) return [];
	const num = normaliserNumero(requete);
	const rangs: { r: number; t: Territoire; champ: Resultat['champ'] }[] = [];
	for (const t of tous) {
		const nom = normaliser(t.nom), chef = normaliser(t.chefLieu);
		let r = -1;
		let champ: Resultat['champ'] = 'nom';
		if (t.code === num) { r = 0; champ = 'numero'; }
		else if (nom.startsWith(q)) r = 1;
		else if (chef.startsWith(q)) { r = 2; champ = 'chefLieu'; }
		else if (/^\d/.test(q) && t.code.toLowerCase().startsWith(q)) { r = 2.5; champ = 'numero'; }
		else if (nom.includes(q)) r = 3;
		else if (chef.includes(q)) { r = 3.5; champ = 'chefLieu'; }
		else if (q.length >= 3) {
			const dn = compare(requete, t.nom), dc = compare(requete, t.chefLieu);
			if (dn !== null) r = 4 + dn / 10;
			else if (dc !== null) { r = 4.5 + dc / 10; champ = 'chefLieu'; }
		}
		if (r >= 0) rangs.push({ r, t, champ });
	}
	rangs.sort((a, b) => a.r - b.r);
	return rangs.slice(0, max).map(({ t, champ }) => ({
		territoire: t,
		champ,
		surlignage: surligner(champ === 'chefLieu' ? t.chefLieu : t.nom, q.replace(/^saint /, 'saint '))
	}));
}
