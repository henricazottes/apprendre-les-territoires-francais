// Sert le dossier build/ comme GitHub Pages : fichiers statiques, `/chemin` → `/chemin.html`
// ou `/chemin/index.html`, et 404.html (statut 404) pour tout le reste.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const RACINE = resolve('build');
const PORT = Number(process.argv[2] ?? 4173);
const TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.webp': 'image/webp',
	'.woff2': 'font/woff2',
	'.ico': 'image/x-icon'
};

const estFichier = (chemin: string) => stat(chemin).then((s) => s.isFile(), () => false);

createServer(async (req, res) => {
	const demande = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
	const base = join(RACINE, demande);
	let fichier: string | null = null;
	if (base.startsWith(RACINE)) {
		for (const essai of [base, base + '.html', join(base, 'index.html')]) {
			if (await estFichier(essai)) {
				fichier = essai;
				break;
			}
		}
	}
	const trouve = fichier !== null && !fichier.endsWith('404.html');
	fichier = trouve ? fichier! : join(RACINE, '404.html');
	res.writeHead(trouve ? 200 : 404, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
	createReadStream(fichier).pipe(res);
}).listen(PORT, () => console.log(`build/ servi sur http://localhost:${PORT}`));
