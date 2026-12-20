/**
 * Icônes de l'application, d'après la planche 0b (variante A, rose plein) :
 * l'Hexagone en blanc entouré des 11 territoires d'outre-mer. Aux petites tailles, l'Hexagone seul.
 * Lancer après `npm run maps` : npm run icons
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RACINE = path.resolve(import.meta.dirname, '..');
const traces = JSON.parse(fs.readFileSync(path.join(RACINE, 'src/lib/data/traces.json'), 'utf8'));
const regions = JSON.parse(fs.readFileSync(path.join(RACINE, 'src/lib/data/regions.json'), 'utf8'));
const ROSE = '#FF5D8F';
const BLANC = '#FFFFFF';

const OM: string[] = regions.find((r: { code: string }) => r.code === 'OM').territoires;
const HEXAGONE: string[] = Object.keys(traces.regions);

type BBox = [number, number, number, number];
// L'Hexagone est dessiné avec les contours des régions : même silhouette, tracé bien plus léger
const trace = (c: string) => traces.territoires[c] ?? traces.regions[c];
function union(codes: string[]): BBox {
	const b: BBox = [Infinity, Infinity, -Infinity, -Infinity];
	for (const c of codes) {
		const [x0, y0, x1, y1] = trace(c).bb;
		b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
	}
	return b;
}

/** Dessine des territoires dans un carré de côté `cote` centré en (cx, cy). */
function forme(codes: string[], cx: number, cy: number, cote: number): string {
	const [x0, y0, x1, y1] = union(codes);
	const k = cote / Math.max(x1 - x0, y1 - y0);
	const tx = cx - (k * (x0 + x1)) / 2, ty = cy - (k * (y0 + y1)) / 2;
	const d = codes.map((c) => trace(c).d).join(' ');
	return `<path transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${k.toFixed(5)})" d="${d}" fill="${BLANC}" stroke="${BLANC}" stroke-width="${(0.6 / k).toFixed(3)}" stroke-linejoin="round"/>`;
}

/** `echelle` réduit le dessin pour la zone de sécurité des icônes masquables. */
function icone(taille: number, opts: { rayon: number; ronde: boolean; echelle?: number }): string {
	const e = opts.echelle ?? 1;
	const c = taille / 2;
	let contenu: string;
	if (opts.ronde) {
		const r = taille * 0.4 * e, petit = taille * 0.13 * e;
		contenu = OM.map((code, i) => {
			const a = (i / OM.length) * 2 * Math.PI - Math.PI / 2;
			return forme([code], c + r * Math.cos(a), c + r * Math.sin(a), petit);
		}).join('') + forme(HEXAGONE, c, c, taille * 0.5 * e);
	} else {
		contenu = forme(HEXAGONE, c, c, taille * 0.78 * e);
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 ${taille} ${taille}"><rect width="${taille}" height="${taille}" rx="${opts.rayon}" fill="${ROSE}"/>${contenu}</svg>`;
}

const png = (svg: string, fichier: string) => sharp(Buffer.from(svg)).png().toFile(path.join(RACINE, 'static', fichier));

fs.mkdirSync(path.join(RACINE, 'static/icons'), { recursive: true });
await png(icone(192, { rayon: 192 * 0.22, ronde: true }), 'icons/icon-192.png');
await png(icone(512, { rayon: 512 * 0.22, ronde: true }), 'icons/icon-512.png');
await png(icone(512, { rayon: 0, ronde: true, echelle: 0.78 }), 'icons/icon-maskable-512.png');
await png(icone(180, { rayon: 0, ronde: true }), 'apple-touch-icon.png');
fs.writeFileSync(path.join(RACINE, 'static/favicon.svg'), icone(32, { rayon: 7, ronde: false }));
console.log('Icônes écrites dans static/');
