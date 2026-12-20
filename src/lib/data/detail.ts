/**
 * Tracés allégés pour l'affichage : à chaque niveau de zoom, la carte ne dessine que les contours
 * visibles, avec juste assez de points pour l'écran. Les tracés complets ne servent qu'en gros plan.
 */
import type { BBox } from './index.ts';

type Allege = { pts: Float32Array; d: string };
type Anneau = { pts: Float32Array; bb: BBox; plein: string; niveaux: Map<number, Allege> };
export type Detail = { anneaux: Anneau[]; bb: BBox };

/** Découpe un tracé « M x y l dx dy … z » en anneaux de points absolus. */
export function decouper(d: string): Detail {
	const anneaux: Anneau[] = [];
	const tout: BBox = [Infinity, Infinity, -Infinity, -Infinity];
	for (const morceau of d.split('M')) {
		if (!morceau) continue;
		const [debut, suite = ''] = morceau.replace('z', '').split('l');
		const n = (debut + ' ' + suite).trim().split(/\s+/).map(Number);
		const pts = new Float32Array(n.length);
		let x = n[0], y = n[1];
		const bb: BBox = [x, y, x, y];
		pts[0] = x;
		pts[1] = y;
		for (let i = 2; i < n.length; i += 2) {
			x += n[i];
			y += n[i + 1];
			pts[i] = x;
			pts[i + 1] = y;
			if (x < bb[0]) bb[0] = x;
			if (x > bb[2]) bb[2] = x;
			if (y < bb[1]) bb[1] = y;
			if (y > bb[3]) bb[3] = y;
		}
		anneaux.push({ pts, bb, plein: 'M' + morceau, niveaux: new Map() });
		tout[0] = Math.min(tout[0], bb[0]);
		tout[1] = Math.min(tout[1], bb[1]);
		tout[2] = Math.max(tout[2], bb[2]);
		tout[3] = Math.max(tout[3], bb[3]);
	}
	return { anneaux, bb: tout };
}

/** Douglas-Peucker sur un anneau fermé : garde les points qui s'écartent de plus de `tol`. */
function simplifier(pts: Float32Array, tol: number): Float32Array {
	const n = pts.length / 2;
	if (n < 5) return pts;
	const garde = new Uint8Array(n);
	// l'anneau est coupé en deux au point le plus éloigné du premier
	let loin = 0, dMax = -1;
	for (let i = 1; i < n; i++) {
		const dx = pts[2 * i] - pts[0], dy = pts[2 * i + 1] - pts[1];
		const dd = dx * dx + dy * dy;
		if (dd > dMax) { dMax = dd; loin = i; }
	}
	garde[0] = garde[loin] = garde[n - 1] = 1;
	const pile: number[] = [0, loin, loin, n - 1];
	const t2 = tol * tol;
	while (pile.length) {
		const b = pile.pop()!, a = pile.pop()!;
		if (b - a < 2) continue;
		const ax = pts[2 * a], ay = pts[2 * a + 1];
		const ux = pts[2 * b] - ax, uy = pts[2 * b + 1] - ay;
		const l2 = ux * ux + uy * uy;
		let pire = -1, ecart = t2;
		for (let i = a + 1; i < b; i++) {
			const vx = pts[2 * i] - ax, vy = pts[2 * i + 1] - ay;
			let dd: number;
			if (l2 === 0) dd = vx * vx + vy * vy;
			else {
				const k = Math.max(0, Math.min(1, (vx * ux + vy * uy) / l2));
				const ex = vx - k * ux, ey = vy - k * uy;
				dd = ex * ex + ey * ey;
			}
			if (dd > ecart) { ecart = dd; pire = i; }
		}
		if (pire >= 0) {
			garde[pire] = 1;
			pile.push(a, pire, pire, b);
		}
	}
	let nb = 0;
	for (let i = 0; i < n; i++) nb += garde[i];
	const r = new Float32Array(nb * 2);
	for (let i = 0, j = 0; i < n; i++) {
		if (!garde[i]) continue;
		r[j++] = pts[2 * i];
		r[j++] = pts[2 * i + 1];
	}
	return r;
}

/** Même écriture compacte que les données : départ absolu, puis écarts au dixième. */
function ecrire(pts: ArrayLike<number>): string {
	const n = pts.length / 2;
	if (n < 3) return '';
	const r = (v: number) => Math.round(v * 10);
	let px = r(pts[0]), py = r(pts[1]);
	let s = 'M' + px / 10 + ' ' + py / 10 + 'l';
	for (let i = 1; i < n; i++) {
		const x = r(pts[2 * i]), y = r(pts[2 * i + 1]);
		if (x === px && y === py) continue;
		s += (x - px) / 10 + ' ' + (y - py) / 10 + ' ';
		px = x;
		py = y;
	}
	return s + 'z';
}

/** Rogne un anneau au rectangle `v` (Sutherland-Hodgman) : ce qui est hors de l'écran n'est pas dessiné. */
function rogner(pts: ArrayLike<number>, v: BBox): number[] {
	let src: ArrayLike<number> = pts;
	for (let cote = 0; cote < 4; cote++) {
		const n = src.length / 2;
		if (n < 3) return [];
		const axe = cote & 1, borne = v[cote], signe = cote < 2 ? 1 : -1;
		const out: number[] = [];
		let ax = src[2 * n - 2], ay = src[2 * n - 1];
		let da = signe * ((axe ? ay : ax) - borne);
		for (let i = 0; i < n; i++) {
			const bx = src[2 * i], by = src[2 * i + 1];
			const db = signe * ((axe ? by : bx) - borne);
			if (da >= 0 !== db >= 0) {
				const k = da / (da - db);
				out.push(ax + k * (bx - ax), ay + k * (by - ay));
			}
			if (db >= 0) out.push(bx, by);
			ax = bx; ay = by; da = db;
		}
		src = out;
	}
	return src as number[];
}

/** Niveau de détail pour une échelle : la tolérance double à chaque niveau. 0 = tracé complet. */
export function niveau(k: number): number {
	// écart toléré : 0,7 px à l'écran au plus ; les données sont au dixième d'unité
	const tol = 0.7 / k;
	return tol <= 0.15 ? 0 : Math.ceil(Math.log2(tol / 0.15));
}
const tolerance = (niv: number) => 0.15 * 2 ** (niv - 1);

/**
 * Tracé à dessiner : les anneaux qui croisent `vue` (tous si absente), au niveau de détail voulu.
 * `petit` écarte les anneaux plus petits que cette taille (îlots invisibles à cette échelle).
 */
export function tracer(detail: Detail, niv: number, vue?: BBox, petit = 0): string {
	let s = '';
	for (const a of detail.anneaux) {
		const bb = a.bb;
		if (vue && (bb[2] < vue[0] || bb[0] > vue[2] || bb[3] < vue[1] || bb[1] > vue[3])) continue;
		if (petit && bb[2] - bb[0] < petit && bb[3] - bb[1] < petit) continue;
		let al = a.niveaux.get(niv);
		if (!al) {
			if (niv === 0) al = { pts: a.pts, d: a.plein };
			else {
				const pts = simplifier(a.pts, tolerance(niv));
				al = { pts, d: pts === a.pts ? a.plein : ecrire(pts) || a.plein };
			}
			a.niveaux.set(niv, al);
		}
		// un grand anneau qui dépasse de la vue est rogné : seul ce qui se voit est dessiné
		const depasse = vue && (bb[0] < vue[0] || bb[2] > vue[2] || bb[1] < vue[1] || bb[3] > vue[3]);
		s += depasse && al.pts.length > 80 ? ecrire(rogner(al.pts, vue)) : al.d;
	}
	return s;
}

const details = new Map<string, Detail>();
/** Découpage d'un tracé, fait une seule fois par clé. */
export function detail(cle: string, d: string): Detail {
	let r = details.get(cle);
	if (!r) details.set(cle, (r = decouper(d)));
	return r;
}

const entiers = new Map<string, string>();
/** Tracé entier (tous ses anneaux) au niveau voulu, gardé en mémoire. */
export function tracerTout(cle: string, d: string, niv: number): string {
	if (niv === 0) return d;
	const id = cle + '@' + niv;
	let r = entiers.get(id);
	if (r === undefined) entiers.set(id, (r = tracer(detail(cle, d), niv)));
	return r;
}
