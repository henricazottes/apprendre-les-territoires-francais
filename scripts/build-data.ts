/**
 * Construit src/lib/data/territoires.json et static/photos/*.webp.
 *
 *   npm run data            (réutilise le cache de scripts/.cache)
 *   npm run data -- --frais (ignore le cache)
 *
 * Se lance à la main, jamais pendant le build. Sources :
 *  1. Wikidata : population, gentilé, territoires limitrophes, position du chef-lieu ;
 *  2. Wikipédia (fr) : résumé du territoire, photo principale de son chef-lieu ;
 *  3. Wikimedia Commons : auteur et licence de chaque photo.
 * Numéro, nom, chef-lieu et région viennent de scripts/base.ts ; le chef-lieu est
 * contrôlé contre Wikidata. scripts/overrides.json corrige une valeur à la main.
 *
 * Écrit aussi scripts/chefs-lieux.json (longitude, latitude), lu par `npm run maps`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BASE, CHEF_LIEU, GENTILES } from './base.ts';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(racine, 'scripts/.cache');
const PHOTOS = path.join(racine, 'static/photos');
const FRAIS = process.argv.includes('--frais');
const UA = 'territoires-build/1.0 (script de build ; Node fetch)';
const LARGEUR_PHOTO = 800;
const QUALITE_WEBP = 40;
// Les miniatures sont demandées en 800 px ; la sortie est réduite pour tenir le budget de 3 Mo.
const LARGEUR_SORTIE = 560;

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(PHOTOS, { recursive: true });

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function http(url: string, type: 'json' | 'buffer', accept?: string): Promise<any> {
	const cle = crypto.createHash('sha1').update(url).digest('hex');
	const fichier = path.join(CACHE, cle + (type === 'json' ? '.json' : '.bin'));
	if (!FRAIS && fs.existsSync(fichier)) {
		const b = fs.readFileSync(fichier);
		return type === 'json' ? JSON.parse(b.toString('utf8')) : b;
	}
	for (let essai = 1; ; essai++) {
		const r = await fetch(url, { headers: { 'User-Agent': UA, ...(accept ? { Accept: accept } : {}) } });
		if (r.ok) {
			const b = Buffer.from(await r.arrayBuffer());
			fs.writeFileSync(fichier, b);
			await pause(400);
			return type === 'json' ? JSON.parse(b.toString('utf8')) : b;
		}
		if (essai >= 6 || (r.status !== 429 && r.status < 500)) throw new Error(`HTTP ${r.status} pour ${url}`);
		// on respecte la consigne du serveur quand il demande de ralentir
		const attente = Number(r.headers.get('retry-after')) || 15 * essai;
		console.warn(`\n  HTTP ${r.status}, nouvelle tentative dans ${attente} s`);
		await pause(attente * 1000);
	}
}

const norm = (s: string) =>
	s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'\-]/g, ' ').replace(/\s+/g, ' ').trim();

type Entite = {
	id: string;
	labels?: Record<string, { value: string }>;
	claims?: Record<string, any[]>;
	sitelinks?: Record<string, { title: string }>;
};

async function entites(ids: string[]): Promise<Record<string, Entite>> {
	const out: Record<string, Entite> = {};
	const uniq = [...new Set(ids)];
	for (let i = 0; i < uniq.length; i += 45) {
		const lot = uniq.slice(i, i + 45);
		const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${lot.join('|')}&props=labels|claims|sitelinks&languages=fr&sitefilter=frwiki`;
		Object.assign(out, (await http(url, 'json')).entities);
	}
	return out;
}

async function entiteParTitre(titre: string): Promise<Entite | null> {
	const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&sites=frwiki&titles=${encodeURIComponent(titre)}&props=labels|claims|sitelinks&languages=fr&sitefilter=frwiki&normalize=1`;
	const e = Object.values((await http(url, 'json')).entities ?? {})[0] as Entite & { missing?: string };
	return e && e.missing === undefined ? e : null;
}

const actuelles = (claims: any[] | undefined) =>
	(claims ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue && !c.qualifiers?.P582);
const preferees = (claims: any[]) => {
	const p = claims.filter((c) => c.rank === 'preferred');
	return p.length ? p : claims;
};

function population(e: Entite): number | null {
	const cs = (e.claims?.P1082 ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue);
	if (!cs.length) return null;
	const date = (c: any) => c.qualifiers?.P585?.[0]?.datavalue?.value?.time ?? '';
	const pref = cs.filter((c) => c.rank === 'preferred');
	const choix = (pref.length ? pref : cs).sort((a, b) => date(b).localeCompare(date(a)))[0];
	return Math.round(Number(choix.mainsnak.datavalue.value.amount));
}

/** Gentilé : on préfère la forme masculine plurielle (« Rhodaniens »). */
function gentile(e: Entite): string {
	const vals: string[] = (e.claims?.P1549 ?? [])
		.filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue?.value?.language === 'fr')
		.map((c) => String(c.mainsnak.datavalue.value.text).trim());
	if (!vals.length) return '';
	const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
	const feminin = (s: string) => /(es|e)$/.test(s) && vals.some((v) => v !== s && norm(s).startsWith(norm(v).replace(/s$/, '').slice(0, -1)));
	const masc = vals.filter((v) => !feminin(v));
	const pluriel = masc.find((v) => /[sx]$/.test(v));
	if (pluriel) return maj(pluriel);
	const m = masc[0] ?? vals[0];
	return maj(/[sxz]$/.test(m) ? m : m + 's');
}

function resumeCourt(extrait: string): string {
	const propre = extrait.replace(/\s+/g, ' ').replace(/\s*\[[^\]]*\]/g, '').trim();
	const phrases = propre.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÝŒ«])/);
	let out = '';
	for (const p of phrases) {
		if (out && (out.length + p.length > 380 || out.split(/(?<=[.!?])\s/).length >= 3)) break;
		out = out ? `${out} ${p}` : p;
	}
	return out;
}

const sansHtml = (s: string) =>
	s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

async function resumeWikipedia(titre: string) {
	return http(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titre.replace(/ /g, '_'))}`, 'json');
}

/** Nom du fichier Commons à partir d'une URL d'image (originale ou miniature). */
function nomFichier(src: string): string {
	const chemin = decodeURIComponent(new URL(src).pathname).split('/');
	const i = chemin.indexOf('thumb');
	// …/thumb/4/4d/<Fichier>/3840px-<Fichier>  ou  …/4/4d/<Fichier>
	return (i >= 0 ? chemin[i + 3] : chemin[chemin.length - 1]).replace(/_/g, ' ');
}

/** Informations Commons (URL de miniature, auteur, licence) pour une liste de fichiers, par lots. */
async function infosImages(fichiers: string[]): Promise<Record<string, any>> {
	const out: Record<string, any> = {};
	const uniq = [...new Set(fichiers)];
	for (let i = 0; i < uniq.length; i += 40) {
		const lot = uniq.slice(i, i + 40);
		const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(lot.map((f) => 'File:' + f).join('|'))}&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=${LARGEUR_PHOTO}`;
		const q = (await http(url, 'json')).query ?? {};
		const renomme: Record<string, string> = {};
		for (const n of q.normalized ?? []) renomme[n.to] = n.from;
		for (const p of Object.values(q.pages ?? {}) as any[]) {
			const demande = (renomme[p.title] ?? p.title).replace(/^File:/, '');
			out[demande] = p.imageinfo?.[0] ?? null;
			out[p.title.replace(/^File:/, '')] = p.imageinfo?.[0] ?? null;
		}
	}
	return out;
}

type Territoire = {
	code: string;
	nom: string;
	chefLieu: string;
	libelleChefLieu: 'Préfecture' | 'Chef-lieu';
	region: string;
	voisins: string[];
	population: number;
	gentile: string;
	resume: string;
	photo: { fichier: string; auteur: string; licence: string; source: string };
	wikipedia: string;
	alias?: string[];
};

async function main() {
	const fichierOverrides = path.join(racine, 'scripts/overrides.json');
	const overrides: Record<string, any> = fs.existsSync(fichierOverrides) ? JSON.parse(fs.readFileSync(fichierOverrides, 'utf8')) : {};

	// 1. Retrouver l'élément Wikidata de chaque territoire
	const sparql = `SELECT ?item ?code ?itemLabel WHERE { ?item wdt:P2586 ?code . SERVICE wikibase:label { bd:serviceParam wikibase:language "fr" } }`;
	const lignes = (await http(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, 'json', 'application/sparql-results+json')).results.bindings as any[];
	const qid: Record<string, string> = {};
	for (const b of BASE) {
		const l = lignes.find((x) => x.code.value.toUpperCase() === b.code && norm(x.itemLabel.value) === norm(b.nom));
		if (l) qid[b.code] = l.item.value.split('/').pop();
		else {
			const e = await entiteParTitre(b.titre ?? b.nom);
			if (!e) throw new Error(`Élément Wikidata introuvable pour ${b.code} ${b.nom}`);
			qid[b.code] = e.id;
		}
	}
	const codeDe: Record<string, string> = Object.fromEntries(Object.entries(qid).map(([c, q]) => [q, c]));
	const terr = await entites(Object.values(qid));

	// 2. Chefs-lieux
	const candidats: Record<string, string[]> = {};
	for (const b of BASE) {
		candidats[b.code] = (terr[qid[b.code]].claims?.P36 ?? [])
			.filter((c) => c.mainsnak?.datavalue)
			.map((c) => c.mainsnak.datavalue.value.id);
	}
	const villes = await entites(Object.values(candidats).flat());
	const chefLieuEntite: Record<string, Entite> = {};
	for (const b of BASE) {
		const voulu = [b.chefLieu, ...(b.alias ?? [])].map(norm);
		let e = candidats[b.code].map((q) => villes[q]).find((v) => v && voulu.includes(norm(v.labels?.fr?.value ?? '')));
		if (!e) {
			const actuels = preferees(actuelles(terr[qid[b.code]].claims?.P36)).map((c) => villes[c.mainsnak.datavalue.value.id]?.labels?.fr?.value);
			console.warn(`⚠ ${b.code} ${b.nom} : chef-lieu « ${b.chefLieu} » absent de Wikidata (P36 : ${actuels.join(', ') || '—'}), recherche par titre`);
			e = (await entiteParTitre(overrides[b.code]?.titreChefLieu ?? b.chefLieu)) ?? undefined;
		}
		if (!e) throw new Error(`Chef-lieu introuvable pour ${b.code} ${b.nom}`);
		chefLieuEntite[b.code] = e;
	}

	// 3. Photos : image principale de l'article du chef-lieu, à défaut son image Wikidata (P18),
	//    sauf fichier imposé dans overrides.json. Les logos et blasons vectoriels sont écartés.
	const candidatsPhoto: Record<string, string[]> = {};
	for (const b of BASE) {
		const liste: string[] = [];
		if (overrides[b.code]?.image) liste.push(overrides[b.code].image);
		else {
			try {
				const r = await resumeWikipedia(chefLieuEntite[b.code].sitelinks?.frwiki?.title ?? b.chefLieu);
				if (r.originalimage?.source) liste.push(nomFichier(r.originalimage.source));
			} catch {
				/* on se rabat sur Wikidata */
			}
			for (const c of chefLieuEntite[b.code].claims?.P18 ?? []) {
				if (c.mainsnak?.datavalue) liste.push(String(c.mainsnak.datavalue.value));
			}
		}
		candidatsPhoto[b.code] = liste.map((f) => f.replace(/_/g, ' ')).filter((f) => /\.(jpe?g|png|webp|tiff?)$/i.test(f));
	}
	const infos = await infosImages(Object.values(candidatsPhoto).flat());

	// Gentilés absents de Wikidata : on lit l'introduction de l'article (« Ses habitants sont appelés les … »)
	const intros: Record<string, string> = {};
	{
		const titres = BASE.map((b) => terr[qid[b.code]].sitelinks?.frwiki?.title ?? b.titre ?? b.nom);
		for (let i = 0; i < titres.length; i += 20) {
			const lot = titres.slice(i, i + 20);
			const url = `https://fr.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&exlimit=20&titles=${encodeURIComponent(lot.join('|'))}`;
			const q = (await http(url, 'json')).query ?? {};
			for (const pg of Object.values(q.pages ?? {}) as any[]) intros[pg.title] = pg.extract ?? '';
		}
	}
	const gentileIntro = (titre: string): string => {
		const m = (intros[titre] ?? '').match(/habitant(?:e)?s[^.]{0,60}?(?:appel|nomm)[^.]{0,25}?\b(?:les |des )?([A-ZÀ-ÝŒ][\wÀ-ÿ’'-]+)/);
		return m ? m[1] : '';
	};

	// 4. Assemblage
	const chefsLieux: Record<string, [number, number]> = {};
	const sortie: Territoire[] = [];
	const erreurs: string[] = [];
	let octets = 0;

	for (const b of BASE) {
		const o = overrides[b.code] ?? {};
		const e = terr[qid[b.code]];
		const ville = chefLieuEntite[b.code];

		const coord = ville.claims?.P625?.find((c) => c.mainsnak?.datavalue)?.mainsnak.datavalue.value;
		if (coord) chefsLieux[b.code] = [Number(coord.longitude.toFixed(4)), Number(coord.latitude.toFixed(4))];

		const voisins = actuelles(e.claims?.P47)
			.map((c) => codeDe[c.mainsnak.datavalue.value.id])
			.filter((c): c is string => !!c && c !== b.code);

		const titre = e.sitelinks?.frwiki?.title ?? b.titre ?? b.nom;
		let resume = '';
		try {
			resume = resumeCourt((await resumeWikipedia(titre)).extract ?? '');
		} catch (err) {
			erreurs.push(`${b.code} : résumé indisponible (${(err as Error).message})`);
		}

		const photo = { fichier: `${b.code}.webp`, auteur: '', licence: '', source: '' };
		try {
			const fichier = candidatsPhoto[b.code].find((f) => infos[f]?.thumburl);
			if (!fichier) throw new Error(`aucune photo utilisable (candidats : ${candidatsPhoto[b.code].join(', ') || 'aucun'}) : en choisir une dans overrides.json`);
			const info = infos[fichier];
			const meta = info.extmetadata ?? {};
			photo.auteur = sansHtml(meta.Artist?.value ?? meta.Credit?.value ?? '');
			photo.licence = sansHtml(meta.LicenseShortName?.value ?? '');
			photo.source = info.descriptionurl ?? '';
			const brut: Buffer = await http(info.thumburl, 'buffer');
			const webp = await sharp(brut).rotate().resize({ width: LARGEUR_SORTIE, withoutEnlargement: true }).webp({ quality: QUALITE_WEBP }).toBuffer();
			fs.writeFileSync(path.join(PHOTOS, photo.fichier), webp);
			octets += webp.length;
		} catch (err) {
			erreurs.push(`${b.code} ${b.nom} : photo — ${(err as Error).message}`);
		}

		const t: Territoire = {
			code: b.code,
			nom: b.nom,
			chefLieu: b.chefLieu,
			libelleChefLieu: CHEF_LIEU.has(b.code) ? 'Chef-lieu' : 'Préfecture',
			region: b.region,
			voisins,
			population: population(e) ?? 0,
			gentile: gentile(e) || gentileIntro(titre) || GENTILES[b.code] || '',
			resume,
			photo,
			wikipedia: `https://fr.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, '_'))}`,
			...(b.alias ? { alias: b.alias } : {})
		};
		const { image: _i, titreChefLieu: _t, photo: oPhoto, ...reste } = o;
		Object.assign(t, reste);
		if (oPhoto) t.photo = { ...t.photo, ...oPhoto };
		sortie.push(t);
		process.stdout.write('.');
	}
	process.stdout.write('\n');

	// Le voisinage doit être réciproque
	const par = Object.fromEntries(sortie.map((t) => [t.code, t]));
	for (const t of sortie) for (const v of t.voisins) if (!par[v].voisins.includes(t.code)) par[v].voisins.push(t.code);
	const ordre = BASE.map((b) => b.code);
	for (const t of sortie) t.voisins = [...new Set(t.voisins)].sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));

	// 5. Contrôles : le script échoue si un champ indispensable manque
	for (const t of sortie) {
		if (!t.chefLieu) erreurs.push(`${t.code} : chef-lieu manquant`);
		if (!t.resume) erreurs.push(`${t.code} : résumé manquant`);
		if (!t.photo.auteur || !t.photo.licence) erreurs.push(`${t.code} ${t.nom} : crédit photo incomplet (auteur « ${t.photo.auteur} », licence « ${t.photo.licence} »)`);
		if (!fs.existsSync(path.join(PHOTOS, t.photo.fichier))) erreurs.push(`${t.code} : fichier photo absent`);
		if (!t.population) console.warn(`⚠ ${t.code} ${t.nom} : population inconnue`);
		if (!t.gentile) console.warn(`⚠ ${t.code} ${t.nom} : gentilé inconnu`);
		if (!chefsLieux[t.code]) console.warn(`⚠ ${t.code} ${t.nom} : position du chef-lieu inconnue`);
	}

	fs.writeFileSync(path.join(racine, 'scripts/chefs-lieux.json'), JSON.stringify(chefsLieux, null, '\t') + '\n');
	if (erreurs.length) {
		console.error(`\n${[...new Set(erreurs)].length} erreur(s) :\n- ${[...new Set(erreurs)].join('\n- ')}`);
		console.error('\nterritoires.json n’a pas été écrit. Corriger via scripts/overrides.json puis relancer.');
		process.exit(1);
	}
	fs.writeFileSync(path.join(racine, 'src/lib/data/territoires.json'), JSON.stringify(sortie, null, '\t') + '\n');
	console.log(`territoires.json : ${sortie.length} territoires · photos : ${(octets / 1e6).toFixed(2)} Mo`);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
