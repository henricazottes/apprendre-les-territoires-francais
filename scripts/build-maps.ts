/**
 * Génère les tracés des cartes : src/lib/data/traces.json, traces-fines.json et regions.json.
 *
 *   npm run maps
 *
 * Sources (fichiers de docs/maquettes/cartes/) :
 *  - IGN Admin Express, via le projet france-geojson (Licence Ouverte) : départements de
 *    l'Hexagone et Corse (departements.geojson) ;
 *  - Natural Earth (domaine public) : outre-mer, pays voisins, monde.
 *
 * Deux niveaux de détail pour l'Hexagone, tirés de la même source par mapshaper, qui allège en
 * gardant les frontières communes identiques d'un département à l'autre :
 *  - traces.json : tracés légers, pour les cartes SVG de toute l'app ;
 *  - traces-fines.json : tracés fins (départements et régions), chargés par Explorer seulement,
 *    où l'on zoome jusqu'à un département.
 *
 * Tout est exprimé dans un même repère : le monde en Mercator, à une échelle où l'Hexagone tient
 * dans 613 × 585 environ (c'était le cadre du premier jeu de tracés, svg-maps). Une seule carte
 * continue, du monde entier jusqu'au département.
 *
 * Si scripts/chefs-lieux.json existe (écrit par `npm run data`), la position réelle
 * de chaque préfecture est projetée ; sinon elle retombe sur le centre du territoire.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';
import 'jsts/org/locationtech/jts/monkey.js';
import GeometryFactory from 'jsts/org/locationtech/jts/geom/GeometryFactory.js';
import Coordinate from 'jsts/org/locationtech/jts/geom/Coordinate.js';
import BufferOp from 'jsts/org/locationtech/jts/operation/buffer/BufferOp.js';
import UnaryUnionOp from 'jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(racine, 'docs/maquettes/cartes');
const OUT = path.join(racine, 'src/lib/data');

type Pt = [number, number];
type Ring = Pt[];
type BBox = [number, number, number, number]; // x0, y0, x1, y1

// ---------- Régions ----------
const REGIONS: Record<string, { nom: string; couleur: string; departements: string }> = {
	ARA: { nom: 'Auvergne-Rhône-Alpes', couleur: '#FFD6A5', departements: '01 03 07 15 26 38 42 43 63 69 73 74' },
	BFC: { nom: 'Bourgogne-Franche-Comté', couleur: '#FDFFB6', departements: '21 25 39 58 70 71 89 90' },
	BRE: { nom: 'Bretagne', couleur: '#CAFFBF', departements: '22 29 35 56' },
	CVL: { nom: 'Centre-Val de Loire', couleur: '#9BF6FF', departements: '18 28 36 37 41 45' },
	COR: { nom: 'Corse', couleur: '#A0C4FF', departements: '2A 2B' },
	GES: { nom: 'Grand Est', couleur: '#BDB2FF', departements: '08 10 51 52 54 55 57 67 68 88' },
	HDF: { nom: 'Hauts-de-France', couleur: '#FFC6FF', departements: '02 59 60 62 80' },
	IDF: { nom: 'Île-de-France', couleur: '#FFADAD', departements: '75 77 78 91 92 93 94 95' },
	NOR: { nom: 'Normandie', couleur: '#B9FBC0', departements: '14 27 50 61 76' },
	NAQ: { nom: 'Nouvelle-Aquitaine', couleur: '#FBE7C6', departements: '16 17 19 23 24 33 40 47 64 79 86 87' },
	OCC: { nom: 'Occitanie', couleur: '#FFCFD2', departements: '09 11 12 30 31 32 34 46 48 65 66 81 82' },
	PDL: { nom: 'Pays de la Loire', couleur: '#CFBAF0', departements: '44 49 53 72 85' },
	PAC: { nom: "Provence-Alpes-Côte d'Azur", couleur: '#90DBF4', departements: '04 05 06 13 83 84' }
};
// Ordre des tuiles des maquettes
const OUTRE_MER = ['971', '972', '973', '974', '976', '975', '977', '978', '986', '987', '988'];
const COULEUR_DROM = '#A0C4FF';
const COULEUR_COM = '#CDB4DB';
const DROM = new Set(['971', '972', '973', '974', '976']);

// ---------- Outils géométriques ----------
const gf = new GeometryFactory();

function ringArea(r: Ring): number {
	let a = 0;
	for (let i = 0; i < r.length; i++) {
		const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length];
		a += x1 * y2 - x2 * y1;
	}
	return Math.abs(a) / 2;
}

function bboxOf(rings: Ring[]): BBox {
	let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
	for (const r of rings) for (const [x, y] of r) {
		if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
	}
	return [x0, y0, x1, y1];
}

/** Douglas-Peucker sur un anneau fermé. */
function simplifyRing(r: Ring, tol: number): Ring {
	if (r.length <= 4 || tol <= 0) return r;
	const pts = r.slice();
	const [fx, fy] = pts[0], [lx, ly] = pts[pts.length - 1];
	if (fx !== lx || fy !== ly) pts.push(pts[0]);
	const keep = new Uint8Array(pts.length);
	keep[0] = keep[pts.length - 1] = 1;
	// point le plus éloigné du premier, pour couper l'anneau en deux
	let far = 0, fd = -1;
	for (let i = 1; i < pts.length - 1; i++) {
		const d = (pts[i][0] - fx) ** 2 + (pts[i][1] - fy) ** 2;
		if (d > fd) { fd = d; far = i; }
	}
	keep[far] = 1;
	const stack: Pt[] = [[0, far], [far, pts.length - 1]];
	const t2 = tol * tol;
	while (stack.length) {
		const [a, b] = stack.pop()!;
		const [ax, ay] = pts[a], [bx, by] = pts[b];
		const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
		let md = -1, mi = -1;
		for (let i = a + 1; i < b; i++) {
			const [px, py] = pts[i];
			let d: number;
			if (len2 === 0) d = (px - ax) ** 2 + (py - ay) ** 2;
			else {
				const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
				d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
			}
			if (d > md) { md = d; mi = i; }
		}
		if (md > t2) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
	}
	const out = pts.filter((_, i) => keep[i]);
	out.pop();
	return out;
}

const fmt = (v: number, dec: number) => {
	const s = v.toFixed(dec);
	return dec > 0 ? s.replace(/\.?0+$/, '') || '0' : s;
};

/** Chemin SVG compact : départ absolu puis segments relatifs. */
function toPath(rings: Ring[], dec: number): string {
	const k = 10 ** dec;
	let out = '';
	for (const r of rings) {
		const q = r.map(([x, y]) => [Math.round(x * k), Math.round(y * k)]);
		const pts: number[][] = [];
		for (const p of q) {
			const last = pts[pts.length - 1];
			if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
		}
		if (pts.length < 3) continue;
		out += `M${fmt(pts[0][0] / k, dec)} ${fmt(pts[0][1] / k, dec)}l`;
		const seg: string[] = [];
		for (let i = 1; i < pts.length; i++) {
			seg.push(`${fmt((pts[i][0] - pts[i - 1][0]) / k, dec)} ${fmt((pts[i][1] - pts[i - 1][1]) / k, dec)}`);
		}
		out += seg.join(' ') + 'z';
	}
	return out;
}

function toJsts(rings: Ring[]): any {
	const polys = rings.map((r) => {
		const cs = r.map(([x, y]) => new Coordinate(x, y));
		cs.push(new Coordinate(r[0][0], r[0][1]));
		return BufferOp.bufferOp(gf.createPolygon(gf.createLinearRing(cs)), 0);
	});
	return UnaryUnionOp.union(gf.createGeometryCollection(polys));
}

/** Point du libellé : centre de gravité du plus grand polygone, ou point intérieur. */
function labelPoint(g: any): Pt {
	let big = g.getGeometryN(0);
	for (let i = 1; i < g.getNumGeometries(); i++) {
		if (g.getGeometryN(i).getArea() > big.getArea()) big = g.getGeometryN(i);
	}
	const c = big.getCentroid();
	const p = big.contains(c) ? c : big.getInteriorPoint();
	return [p.getX(), p.getY()];
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

// ---------- 1. Repère ----------
// Degrés → repère de la carte : x = A·lon + B ; y = C·mercator(lat) + D. Ces valeurs fixent le
// repère de toutes les données (tracés, centres, préfectures) : ne pas les changer.
const A = 41.767518228463416, B = 214.54469349176347, C = -2370.3641850926915, D = 2466.740428191795;
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const proj = (lon: number, lat: number): Pt => [A * lon + B, C * merc(Math.max(-85, Math.min(85, lat))) + D];

type Feature = { properties: { name: string; code?: string; region?: string }; geometry: { type: string; coordinates: any } };
const polysOf = (f: Feature): number[][][][] =>
	f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;

// ---------- 2. Départements et régions de l'Hexagone ----------
const D2R: Record<string, string> = {};
for (const [r, v] of Object.entries(REGIONS)) for (const c of v.departements.split(' ')) D2R[c] = r;

const source: { features: Feature[] } = JSON.parse(fs.readFileSync(path.join(SRC, 'departements.geojson'), 'utf8'));
if (source.features.length !== 96) throw new Error(`96 départements attendus, ${source.features.length} trouvés`);
for (const f of source.features) {
	const region = D2R[f.properties.code!];
	if (!region) throw new Error(`Département sans région : ${f.properties.code}`);
	f.properties.region = region;
}

/**
 * Départements allégés (part des points gardée), et régions obtenues en fondant leurs
 * départements : les frontières communes restent identiques de part et d'autre.
 */
async function alleger(part: string): Promise<{ departements: Feature[]; regions: Feature[] }> {
	const sorties = await mapshaper.applyCommands(
		`-i source.json -simplify ${part} weighted keep-shapes -o departements.json format=geojson precision=0.00001 -dissolve region -o regions.json format=geojson precision=0.00001`,
		{ 'source.json': JSON.stringify(source) }
	);
	const lire = (nom: string) => JSON.parse(String(sorties[nom])).features as Feature[];
	return { departements: lire('departements.json'), regions: lire('regions.json') };
}
// 6 % : autant de points que l'ancien jeu de tracés ; 30 % : Paris passe de 12 à 52 points
const [leger, fin] = await Promise.all([alleger('6%'), alleger('30%')]);

/** Tous les anneaux d'une entité, projetés. Un trou (enclave) tourne à l'envers de son contour. */
const anneaux = (f: Feature): Ring[] =>
	polysOf(f).flatMap((poly) => poly.map((ring) => ring.slice(0, -1).map(([lon, lat]) => proj(lon, lat)))).filter((r) => r.length >= 3);

type Trace = { d: string; bb: BBox; c: Pt; pref: Pt };
const territoires: Record<string, Trace> = {};
const geoms: Record<string, any> = {};
for (const f of leger.departements) {
	const code = f.properties.code!;
	const rings = anneaux(f);
	const g = toJsts(rings);
	geoms[code] = g;
	const c = labelPoint(g);
	territoires[code] = {
		d: toPath(rings, 1),
		bb: bboxOf(rings).map(r1) as BBox,
		c: [r1(c[0]), r1(c[1])],
		pref: [r1(c[0]), r1(c[1])]
	};
}
const codesHexagone = Object.keys(territoires).sort();

const regionsTrace: Record<string, { d: string; bb: BBox; c: Pt }> = {};
for (const f of leger.regions) {
	const rings = anneaux(f);
	const c = labelPoint(toJsts(rings));
	regionsTrace[f.properties.region!] = { d: toPath(rings, 1), bb: bboxOf(rings).map(r1) as BBox, c: [r1(c[0]), r1(c[1])] };
}

// Tracés fins : au centième d'unité (27 m environ)
const fins = {
	territoires: Object.fromEntries(fin.departements.map((f) => [f.properties.code!, toPath(anneaux(f), 2)])),
	regions: Object.fromEntries(fin.regions.map((f) => [f.properties.region!, toPath(anneaux(f), 2)]))
};

// Voisinage géométrique des départements (sert à dire quelles régions se touchent)
const gros: Record<string, any> = {};
for (const c of codesHexagone) gros[c] = BufferOp.bufferOp(geoms[c], 0.6);
const voisinsGeo: Record<string, string[]> = {};
for (const a of codesHexagone) {
	voisinsGeo[a] = codesHexagone.filter((b) => {
		if (a === b) return false;
		const [ax0, ay0, ax1, ay1] = territoires[a].bb, [bx0, by0, bx1, by1] = territoires[b].bb;
		if (ax1 + 2 < bx0 || bx1 + 2 < ax0 || ay1 + 2 < by0 || by1 + 2 < ay0) return false;
		const inter = gros[a].intersection(gros[b]);
		return inter.getArea() > 3; // un simple coin commun ne compte pas
	});
}
const regions = [
	...Object.entries(REGIONS).map(([code, v]) => {
		const deps = v.departements.split(' ');
		const voisines = new Set<string>();
		for (const d of deps) for (const n of voisinsGeo[d]) if (D2R[n] !== code) voisines.add(D2R[n]);
		return { code, nom: v.nom, couleur: v.couleur, territoires: deps, voisines: [...voisines].sort() };
	}),
	{ code: 'OM', nom: 'Outre-mer', couleur: COULEUR_DROM, territoires: OUTRE_MER, voisines: [] as string[] }
];

// ---------- 3. Monde ----------
const eu: Feature[] = JSON.parse(fs.readFileSync(path.join(SRC, 'eu.json'), 'utf8'));
const om: Feature[] = JSON.parse(fs.readFileSync(path.join(SRC, 'om.json'), 'utf8'));
const world: { features: Feature[] } = JSON.parse(fs.readFileSync(path.join(SRC, 'world50.json'), 'utf8'));

const LAT_HAUT = 84, LAT_BAS = -80;
const monde: BBox = [proj(-180, 0)[0], proj(0, LAT_HAUT)[1], proj(180, 0)[0], proj(0, LAT_BAS)[1]];

function projRing(ring: number[][]): Ring {
	const lons = ring.map((p) => p[0]);
	const span = Math.max(...lons) - Math.min(...lons);
	// anneau à cheval sur l'antiméridien (pointe est de la Russie, Fidji) : on le ramène d'un seul
	// côté, en le laissant dépasser du bord est du monde. La carte qui fait le tour du globe
	// (MapGL) reporte ce qui dépasse à l'ouest ; le borner au bord coupait la côte en ligne droite.
	const shift = span > 180;
	const out = ring.map(([lon, lat]) => proj(shift && lon < 0 ? lon + 360 : lon, lat));
	const [fx, fy] = out[0], [lx, ly] = out[out.length - 1];
	if (fx === lx && fy === ly) out.pop();
	return out;
}

// ---------- 4. Outre-mer ----------
const ZONES_FRANCE: Record<string, [number, number, number, number]> = {
	'971': [-62, 15.7, -60.9, 16.7],
	'972': [-61.4, 14.2, -60.7, 15.0],
	'973': [-55, 2, -51, 6.2],
	'974': [55, -21.6, 56, -20.7],
	'976': [44.9, -13.2, 45.4, -12.5]
};
const NOMS_COM: Record<string, string> = {
	'St. Pierre and Miquelon': '975',
	'St-Barthélemy': '977',
	'St-Martin': '978',
	'Wallis and Futuna Is.': '986',
	'Fr. Polynesia': '987',
	'New Caledonia': '988'
};
const brutsOM: Record<string, Ring[]> = Object.fromEntries(OUTRE_MER.map((c) => [c, []]));
for (const f of om) {
	for (const poly of polysOf(f)) {
		const ring = poly[0];
		if (f.properties.name === 'France') {
			const [lon, lat] = ring[0];
			const code = Object.entries(ZONES_FRANCE).find(([, z]) => lon >= z[0] && lon <= z[2] && lat >= z[1] && lat <= z[3])?.[0];
			if (code) brutsOM[code].push(projRing(ring));
		} else {
			const code = NOMS_COM[f.properties.name];
			if (code) brutsOM[code].push(projRing(ring));
		}
	}
}
for (const code of OUTRE_MER) {
	const bruts = brutsOM[code];
	if (!bruts.length) throw new Error(`Aucun tracé pour ${code}`);
	const [x0, y0, x1, y1] = bboxOf(bruts);
	const taille = Math.max(x1 - x0, y1 - y0);
	// Presque tout le détail de la source est gardé (0,03 unité ≈ 80 m) : Explorer zoome jusqu'à une
	// île, et les cartes allègent elles-mêmes le tracé selon l'échelle. Une tolérance tirée de
	// l'emprise réduisait les îles d'un archipel étendu (Polynésie) à quelques points.
	const tol = Math.min(taille / 500, 0.03);
	const rings = bruts.map((r) => simplifyRing(r, tol)).filter((r) => r.length >= 3);
	const g = toJsts(rings);
	const c = labelPoint(g);
	const dec = 3;
	territoires[code] = {
		d: toPath(rings, dec),
		bb: bboxOf(rings).map((v) => Math.round(v * 1000) / 1000) as BBox,
		c: [r2(c[0]), r2(c[1])],
		pref: [r2(c[0]), r2(c[1])]
	};
}

// ---------- 5. Positions réelles des préfectures ----------
const fichierChefsLieux = path.join(racine, 'scripts/chefs-lieux.json');
if (fs.existsSync(fichierChefsLieux)) {
	const cl: Record<string, [number, number]> = JSON.parse(fs.readFileSync(fichierChefsLieux, 'utf8'));
	let n = 0;
	for (const [code, lonlat] of Object.entries(cl)) {
		if (!territoires[code] || !lonlat) continue;
		const [x, y] = proj(lonlat[0], lonlat[1]);
		const [x0, y0, x1, y1] = territoires[code].bb;
		const m = Math.max(x1 - x0, y1 - y0) * 0.15;
		// garde-fou : le point doit tomber dans l'emprise du territoire
		if (x < x0 - m || x > x1 + m || y < y0 - m || y > y1 + m) {
			console.warn(`Préfecture hors emprise pour ${code}, centre conservé`);
			continue;
		}
		territoires[code].pref = [r2(x), r2(y)];
		n++;
	}
	console.log(`Préfectures placées : ${n}`);
} else {
	console.warn('scripts/chefs-lieux.json absent : préfectures placées au centre (lancer `npm run data`).');
}

// ---------- 6. Pays voisins (détail fin) et monde (grossier) ----------
const voisinsRings: Ring[] = [];
for (const f of eu) {
	if (f.properties.name === 'France') continue;
	for (const poly of polysOf(f)) {
		const r = simplifyRing(projRing(poly[0]), 0.25);
		if (r.length >= 3 && ringArea(r) > 0.5) voisinsRings.push(r);
	}
}
const dejaFins = new Set([...eu.map((f) => f.properties.name), ...Object.keys(NOMS_COM)]);
// Autour de chaque territoire d'outre-mer, les côtes voisines gardent du détail
const foyers: BBox[] = OUTRE_MER.map((c) => {
	const [x0, y0, x1, y1] = territoires[c].bb;
	const m = 3 * A;
	return [x0 - m, y0 - m, x1 + m, y1 + m];
});
const mondeRings: Ring[] = [];
for (const f of world.features) {
	const nom = f.properties.name;
	if (dejaFins.has(nom)) continue;
	for (const poly of polysOf(f)) {
		let anneaux: number[][][] = [poly[0]];
		if (nom === 'Antarctica') {
			// le contour utile est parfois stocké comme « trou » d'un polygone couvrant le globe
			anneaux = poly.length > 1 ? poly.slice(1) : [poly[0]];
			anneaux = anneaux.map((cs) => {
				const lons = cs.map((p) => p[0]);
				if (Math.max(...lons) - Math.min(...lons) <= 300) return cs;
				let i = 1, saut = 0;
				for (let j = 1; j < cs.length; j++) {
					const s = Math.abs(cs[j][0] - cs[j - 1][0]);
					if (s > saut) { saut = s; i = j; }
				}
				const ouvert = [...cs.slice(i), ...cs.slice(1, i)];
				return [...ouvert, [ouvert[ouvert.length - 1][0], -89], [ouvert[0][0], -89]];
			});
		}
		for (const cs of anneaux) {
			const brut =
				nom === 'Antarctica'
					? cs.map(([lon, lat]) => {
							const p = proj(lon, lat);
							return [p[0], Math.min(p[1], monde[3] + 40)] as Pt;
						})
					: projRing(cs);
			const [x0, y0, x1, y1] = bboxOf([brut]);
			const fin = foyers.some((z) => x1 >= z[0] && x0 <= z[2] && y1 >= z[1] && y0 <= z[3]);
			const r = simplifyRing(brut, fin ? 0.5 : 5);
			if (r.length >= 3 && ringArea(r) > (fin ? 0.3 : 30)) mondeRings.push(r);
		}
	}
}

// ---------- 7. Écriture ----------
const traces = {
	hexagone: [0, 0, 613, 585] as BBox,
	monde: monde.map(r1) as BBox,
	// conversion degrés → repère de la carte : x = a·lon + b ; y = c·mercator(lat) + d
	projection: { a: A, b: B, c: C, d: D },
	territoires,
	regions: regionsTrace,
	fond: { voisins: toPath(voisinsRings, 1), monde: toPath(mondeRings, 1) }
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'traces.json'), JSON.stringify(traces));
fs.writeFileSync(path.join(OUT, 'traces-fines.json'), JSON.stringify(fins));
fs.writeFileSync(path.join(OUT, 'regions.json'), JSON.stringify(regions, null, '\t') + '\n');

const ko = (s: string) => `${(Buffer.byteLength(s) / 1024).toFixed(0)} Ko`;
console.log(`traces.json : ${ko(JSON.stringify(traces))} (voisins ${ko(traces.fond.voisins)}, monde ${ko(traces.fond.monde)})`);
console.log(`traces-fines.json : ${ko(JSON.stringify(fins))}`);
console.log(`Territoires : ${Object.keys(territoires).length} · régions : ${regions.length}`);
console.log(`Couleurs outre-mer : DROM ${COULEUR_DROM}, COM ${COULEUR_COM} (${[...DROM].join(', ')} sont des DROM)`);
