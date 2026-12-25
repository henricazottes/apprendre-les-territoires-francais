/**
 * Les tracés de la carte en GeoJSON, pour la carte MapLibre (notes/closed/fluidite-carte.md).
 *
 * MapLibre impose Web Mercator. Le repère de nos tracés est déjà un Mercator à 1 % près
 * (les deux axes n'ont pas tout à fait la même échelle) : plutôt que de revenir aux vraies
 * latitudes, on place le repère tel quel dans le carré Mercator, à la même échelle sur les deux
 * axes. La carte affichée est donc exactement celle du SVG ; les longitudes sont les vraies,
 * les latitudes sont fictives à 1 % près (rien ne s'en sert).
 */
import { detail } from './detail.ts';
import { TRACES, type BBox } from './index.ts';

type Position = [number, number];
type Polygone = Position[][];
export type Entite<P> = { type: 'Feature'; properties: P; geometry: { type: 'MultiPolygon'; coordinates: Polygone[] } | { type: 'Point'; coordinates: Position } };
export type Collection<P> = { type: 'FeatureCollection'; features: Entite<P>[] };

/** Largeur du monde en unités de la carte : elle occupe les 360° de MapLibre. */
const LARGEUR = TRACES.monde[2] - TRACES.monde[0];
const Y_EQUATEUR = TRACES.projection.d;
/** Taille du monde en pixels au zoom 0 de MapLibre. */
const MONDE_Z0 = 512;

export const lng = (x: number) => ((x - TRACES.monde[0]) / LARGEUR) * 360 - 180;
export const lat = (y: number) => (360 / Math.PI) * Math.atan(Math.exp((-(y - Y_EQUATEUR) / LARGEUR) * 2 * Math.PI)) - 90;
export const position = (x: number, y: number): Position => [lng(x), lat(y)];

/** Zoom MapLibre pour une échelle `k` (pixels écran par unité de la carte), et l'inverse. */
export const zoomDe = (k: number) => Math.log2((k * LARGEUR) / MONDE_Z0);
export const echelleDe = (zoom: number) => (MONDE_Z0 * 2 ** zoom) / LARGEUR;

/** Emprise du monde, pour borner la vue. */
export const BORNES_MONDE: [Position, Position] = [position(TRACES.monde[0], TRACES.monde[3]), position(TRACES.monde[2], TRACES.monde[1])];

function aire(pts: Float32Array): number {
	let s = 0;
	for (let i = 0, n = pts.length / 2; i < n; i++) {
		const j = (i + 1) % n;
		s += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1];
	}
	return s / 2;
}

function contient(pts: Float32Array, x: number, y: number): boolean {
	let dedans = false;
	for (let i = 0, n = pts.length / 2, j = n - 1; i < n; j = i++) {
		const xi = pts[2 * i], yi = pts[2 * i + 1], xj = pts[2 * j], yj = pts[2 * j + 1];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
	}
	return dedans;
}

function anneau(pts: Float32Array): Position[] {
	const r: Position[] = [];
	for (let i = 0; i < pts.length; i += 2) r.push(position(pts[i], pts[i + 1]));
	r.push(r[0]);
	return r;
}

/**
 * Polygones d'un tracé. Comme en SVG, un anneau qui tourne à l'envers du plus grand est un trou
 * (l'enclave de Valréas dans la Drôme, par exemple) : il est rattaché à l'anneau qui le contient.
 */
export function polygones(cle: string, d: string): Polygone[] {
	const anneaux = detail(cle, d).anneaux.map((a) => ({ pts: a.pts, aire: aire(a.pts) }));
	if (!anneaux.length) return [];
	const sens = Math.sign(anneaux.reduce((a, b) => (Math.abs(b.aire) > Math.abs(a.aire) ? b : a)).aire);
	const pleins = anneaux.filter((a) => Math.sign(a.aire) === sens).map((a) => ({ pts: a.pts, polygone: [anneau(a.pts)] }));
	for (const trou of anneaux) {
		if (!trou.aire || Math.sign(trou.aire) === sens) continue;
		pleins.find((p) => contient(p.pts, trou.pts[0], trou.pts[1]))?.polygone.push(anneau(trou.pts));
	}
	return pleins.map((p) => p.polygone);
}

export function surface<P>(cle: string, d: string, properties: P): Entite<P> {
	return { type: 'Feature', properties, geometry: { type: 'MultiPolygon', coordinates: polygones(cle, d) } };
}

export function point<P>([x, y]: [number, number], properties: P): Entite<P> {
	return { type: 'Feature', properties, geometry: { type: 'Point', coordinates: position(x, y) } };
}

export const collection = <P>(features: Entite<P>[]): Collection<P> => ({ type: 'FeatureCollection', features });

/** Taille d'un territoire (côté du carré de même surface que son emprise), en unités de la carte. */
export const taille = (bb: BBox) => Math.sqrt((bb[2] - bb[0]) * (bb[3] - bb[1]));
