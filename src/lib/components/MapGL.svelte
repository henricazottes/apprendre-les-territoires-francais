<script lang="ts">
	/**
	 * La carte de l'accueil, d'Explorer et des questions, dessinée par MapLibre GL JS (WebGL),
	 * voir notes/closed/fluidite-carte.md.
	 * La carte graphique redessine les tracés à chaque image : le geste reste fluide sur téléphone,
	 * ce que le SVG de MapView (les autres cartes de l'app) ne tenait pas sur une carte du monde.
	 *
	 * Les étiquettes sont des images fabriquées ici avec la police de l'app, puis posées par MapLibre :
	 * pas de glyphes à convertir ni à télécharger, la carte reste hors ligne.
	 */
	import { onMount } from 'svelte';
	import { Map as Carte, setWorkerUrl, type AddLayerObject, type GeoJSONSource } from 'maplibre-gl';
	import urlTravailleur from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { BORNES_MONDE, collection, echelleDe, point, position, surface, taille, zoomDe } from '#lib/data/geojson.ts';
	import { CODES, OUTRE_MER, TRACES, estOutreMer, territoire, unionBBox, type BBox } from '#lib/data/index.ts';
	import tracesFines from '#lib/data/traces-fines.json';

	type Calques = { numero: boolean; nom: boolean; chefLieu: boolean };
	type Filtre = Extract<AddLayerObject, { type: 'line' }>['filter'];

	let {
		couleur,
		cadre,
		marge = 0.06,
		retrait = { haut: 0, bas: 0 },
		surlignes = [],
		calques = { numero: true, nom: true, chefLieu: true },
		mesure = false,
		dpr,
		label = 'Carte',
		onchoix,
		anonyme = false,
		cliquables,
		tailleMin = 0,
		defile = false,
		ongeste,
		auMin = $bindable(false),
		auMax = $bindable(false)
	}: {
		couleur: (code: string) => string;
		/** Zone cadrée à l'ouverture ; par défaut, l'ensemble des territoires */
		cadre?: BBox;
		marge?: number;
		/** Hauteur masquée en haut et en bas (en-tête, tiroir) : le cadrage l'évite */
		retrait?: { haut: number; bas: number };
		/** Territoires entourés par-dessus tout (sélection) */
		surlignes?: { code: string; trait: string }[];
		calques?: Calques;
		/** Affiche des mesures de fluidité (diagnostic) */
		mesure?: boolean;
		/** Densité de pixels du dessin ; par défaut, celle de l'écran */
		dpr?: number;
		label?: string;
		onchoix?: (code: string) => void;
		/** Carte de question : ni numéro, ni nom, ni repère d'outre-mer, ni contour de région */
		anonyme?: boolean;
		/** Territoires que l'on peut toucher ; par défaut, tous */
		cliquables?: string[];
		/** Taille à l'écran (px) sous laquelle un territoire n'est pas sélectionnable */
		tailleMin?: number;
		/** Fond d'écran : la carte prend de la hauteur et défile seule autour du globe */
		defile?: boolean;
		/** Pendant le défilé, l'utilisateur a pris la carte en main (glisser, zoomer) */
		ongeste?: () => void;
		auMin?: boolean;
		auMax?: boolean;
	} = $props();

	let conteneur: HTMLDivElement;
	let racine: HTMLDivElement;
	let carte: Carte | undefined;
	let pret = $state(false);

	const T = TRACES.territoires;
	/*
	 * Ici on zoome jusqu'à un département : la carte prend les tracés fins de l'Hexagone (ceux de
	 * l'outre-mer le sont déjà). MapLibre les allège de lui-même selon le zoom, tuile par tuile.
	 */
	const FINS = tracesFines as { territoires: Record<string, string>; regions: Record<string, string> };
	const contour = <P,>(code: string, proprietes: P) => surface('f' + code, FINS.territoires[code] ?? T[code].d, proprietes);
	const [, MY0, , MY1] = TRACES.monde;
	const css = (nom: string) => getComputedStyle(conteneur).getPropertyValue(nom).trim();
	const resoudre = (c: string) => (c.startsWith('var(') ? css(c.slice(4, -1)) : c);

	// ---------- Vue ----------
	/*
	 * La carte fait le tour du globe : elle se répète à l'infini d'est en ouest. Du nord au sud elle
	 * s'arrête à l'emprise du monde, et le dézoom quand le monde tient en hauteur.
	 */
	const kMin = () => conteneur.clientHeight / (MY1 - MY0);
	const ZOOM_MAX = zoomDe(400);

	/** La zone tient dans la partie visible, avec une marge. */
	function ajuster(bb: BBox, bas = retrait.bas) {
		const w = conteneur.clientWidth, h = conteneur.clientHeight;
		const hh = Math.max(1, h - retrait.haut - bas);
		const k = Math.max(Math.min(w / Math.max(bb[2] - bb[0], 0.001), hh / Math.max(bb[3] - bb[1], 0.001)) * (1 - 2 * marge), kMin());
		// le centre de l'écran n'est pas celui de la partie visible : il est décalé d'autant
		return { center: position((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2 + (bas - retrait.haut) / 2 / k), zoom: zoomDe(k) };
	}

	export function zoomer(facteur: number) {
		carte?.easeTo({ zoom: carte.getZoom() + Math.log2(facteur), duration: 200 });
	}
	/** Cadre une zone ; `bas` remplace la hauteur masquée en bas (fiche ouverte). */
	export function cadrer(bb: BBox, anime = true, bas?: number) {
		clearTimeout(attente);
		carte?.easeTo({ ...ajuster(bb, bas), duration: anime ? 450 : 0 });
	}

	/**
	 * Rejoint une zone depuis la vue du globe : la carte saute d'abord, sans animation, à la vue
	 * d'ensemble centrée sur l'Hexagone, puis plonge vers l'arrivée. On voit où elle se trouve.
	 */
	export function voler(bb: BBox) {
		if (!carte) return;
		carte.stop();
		carte.jumpTo({ center: position((HEXA[0] + HEXA[2]) / 2, (HEXA[1] + HEXA[3]) / 2), zoom: zoomDe(kMin()) });
		// un court arrêt sur le globe, puis un départ et une arrivée en douceur
		clearTimeout(attente);
		attente = setTimeout(() => carte?.flyTo({ ...ajuster(bb), duration: DUREE_VOL, easing: (t) => t * t * (3 - 2 * t) }), 250);
	}
	let attente: ReturnType<typeof setTimeout> | undefined;
	/** La même durée pour toutes les arrivées, qu'il faille zoomer peu (Hexagone) ou beaucoup (une petite île). */
	const DUREE_VOL = 2500;
	const HEXA = unionBBox(CODES.filter((c) => !estOutreMer(c)));

	function bornes() {
		if (!carte) return;
		// un rien en dessous : c'est l'emprise du monde (maxBounds) qui arrête le dézoom
		carte.setMinZoom(zoomDe(kMin()) - 0.01);
		limites();
	}
	function limites() {
		if (!carte) return;
		const z = carte.getZoom();
		auMin = z <= zoomDe(kMin()) + 0.01;
		auMax = z >= ZOOM_MAX - 0.01;
	}

	// ---------- Étiquettes ----------
	/*
	 * Une étiquette apparaît quand son territoire dépasse une taille à l'écran. MapLibre
	 * ne sait masquer selon le zoom que par calque : les territoires sont rangés
	 * par taille, au quart de niveau de zoom près, et chaque groupe a ses calques.
	 */
	const SEUIL = { numero: 17, nom: 74, chefLieu: 120 };
	const groupe = (code: string) => Math.round(Math.log2(taille(T[code].bb)) * 4);
	const zoomSeuil = (g: number, px: number) => Math.min(24, Math.max(0, zoomDe(px / 2 ** (g / 4))));
	const groupes = [...new Set(CODES.map(groupe))];
	const image = (prefixe: string) => ['concat', prefixe, ['get', 'code']] as unknown as string;

	type Ligne = { texte: string; corps: number; graisse: number; couleur: string; halo?: [number, number]; y: number };
	const MARGE_IMAGE = 4;
	const toile = document.createElement('canvas');

	/**
	 * Dessine une étiquette et la donne à MapLibre. Le point d'ancrage est au centre de l'image ;
	 * sa hauteur est au plus juste, car c'est elle qui décide des chevauchements.
	 */
	function vignette(id: string, lignes: Ligne[], demiHauteur: number) {
		if (!carte) return;
		const ctx = toile.getContext('2d', { willReadFrequently: true })!;
		const p = carte.getPixelRatio();
		const police = (l: Ligne) => `${l.graisse} ${l.corps}px ${css('--font')}`;
		let largeur = 0;
		for (const l of lignes) {
			ctx.font = police(l);
			largeur = Math.max(largeur, ctx.measureText(l.texte).width);
		}
		const w = Math.ceil(largeur) + 2 * MARGE_IMAGE;
		toile.width = Math.ceil(w * p);
		toile.height = Math.ceil(2 * demiHauteur * p);
		ctx.scale(p, p);
		ctx.textAlign = 'center';
		ctx.lineJoin = 'round';
		for (const l of lignes) {
			ctx.font = police(l);
			if (l.halo) {
				ctx.lineWidth = l.halo[0];
				ctx.strokeStyle = `rgba(255,255,255,${l.halo[1]})`;
				ctx.strokeText(l.texte, w / 2, demiHauteur + l.y);
			}
			ctx.fillStyle = l.couleur;
			ctx.fillText(l.texte, w / 2, demiHauteur + l.y);
		}
		carte.addImage(id, ctx.getImageData(0, 0, toile.width, toile.height), { pixelRatio: p });
	}

	/** Image demandée par un calque : `n:` numéro, `nn:` numéro et nom, `m:` nom, `c:` chef-lieu, `r:` repère. */
	function fabriquer(id: string) {
		const i = id.indexOf(':');
		const genre = id.slice(0, i), reste = id.slice(i + 1);
		const encre = css('--ink');
		// corps : --fs-sm (13) pour le numéro, --fs-xs (11) pour le reste
		const numero = (y: number): Ligne => ({ texte: reste, corps: 13, graisse: 900, couleur: encre, y });
		const nom = (y: number): Ligne => ({ texte: territoire(reste).nom, corps: 11, graisse: 800, couleur: encre, halo: [2.5, 0.7], y });
		if (genre === 'n') vignette(id, [numero(4)], 10);
		else if (genre === 'nn') vignette(id, [numero(-3), nom(11)], 16);
		else if (genre === 'm') vignette(id, [nom(4)], 11);
		else if (genre === 'c') vignette(id, [{ texte: territoire(reste).chefLieu, corps: 11, graisse: 700, couleur: css('--muted'), halo: [2.5, 0.7], y: 4 }], 8);
		else if (genre === 'r') vignette(id, [{ texte: reste, corps: 11, graisse: 800, couleur: encre, halo: [3, 1], y: 4 }], 11);
	}

	/** Vue monde : les territoires d'outre-mer trop petits sont entourés et numérotés */
	function reperes(): AddLayerObject[] {
		const fin = (code: string) => zoomSeuil(groupe(code), SEUIL.numero);
		const ANTILLES = ['971', '972', '977', '978'];
		// tant que les quatre sont petits, leurs numéros sont regroupés deux par deux
		const finAntilles = Math.min(...ANTILLES.map(fin));
		const calquesReperes: AddLayerObject[] = [];
		const texte = (code: string, t: string, min: number, max: number, dx: number, dy: number, gauche: boolean) => {
			if (max <= min) return;
			calquesReperes.push({
				id: `repere-${code}-${min}`, type: 'symbol', source: 'centres', filter: ['==', ['get', 'code'], code], minzoom: min, maxzoom: max,
				layout: { 'icon-image': `r:${t}`, 'icon-anchor': gauche ? 'left' : 'right', 'icon-offset': [dx + (gauche ? -MARGE_IMAGE : MARGE_IMAGE), dy - 4], 'icon-allow-overlap': true, 'icon-ignore-placement': true }
			});
		};
		for (const code of OUTRE_MER) {
			const max = fin(code);
			if (max <= 0) continue;
			calquesReperes.push({
				id: `repere-${code}`, type: 'circle', source: 'centres', filter: ['==', ['get', 'code'], code], maxzoom: max,
				paint: { 'circle-radius': 7, 'circle-opacity': 0, 'circle-stroke-color': css('--ocean'), 'circle-stroke-width': 1.6 }
			});
			if (ANTILLES.includes(code)) {
				if (code === '971') texte(code, '971 · 972', 0, finAntilles, -11, 6, false);
				if (code === '977') texte(code, '977 · 978', 0, finAntilles, -11, -8, false);
				texte(code, code, finAntilles, max, 11, 4, true);
			} else if (code === '976') texte(code, code, 0, max, -11, 4, false);
			else texte(code, code, 0, max, 11, 4, true);
		}
		return calquesReperes;
	}

	function calquesEtiquettes(): AddLayerObject[] {
		const points: AddLayerObject[] = [], noms: AddLayerObject[] = [], numeros: AddLayerObject[] = [];
		for (const g of groupes) {
			const filter: Filtre = ['==', ['get', 'g'], g];
			const zNumero = zoomSeuil(g, SEUIL.numero), zNom = zoomSeuil(g, SEUIL.nom), zChef = zoomSeuil(g, SEUIL.chefLieu);
			points.push({
				id: `chef-point-${g}`, type: 'circle', source: 'chefs-lieux', filter, minzoom: zChef,
				paint: { 'circle-radius': 3, 'circle-color': css('--ink'), 'circle-stroke-color': css('--white'), 'circle-stroke-width': 1.2 }
			});
			// le nom du chef-lieu s'efface s'il chevauche une étiquette de territoire
			noms.push({ id: `chef-nom-${g}`, type: 'symbol', source: 'chefs-lieux', filter, minzoom: zChef, layout: { 'icon-image': image('c:'), 'icon-offset': [0, 10], 'icon-padding': 0 } });
			// petit : le numéro seul ; grand : le nom, sous le numéro s'il est affiché
			numeros.push({ id: `petit-${g}`, type: 'symbol', source: 'centres', filter, minzoom: zNumero, maxzoom: zNom, layout: { 'icon-image': image('n:'), 'icon-allow-overlap': true, 'icon-padding': 0 } });
			numeros.push({ id: `grand-${g}`, type: 'symbol', source: 'centres', filter, minzoom: zNom, layout: { 'icon-image': image('nn:'), 'icon-allow-overlap': true, 'icon-padding': 0 } });
		}
		// les étiquettes des territoires sont au-dessus : elles sont placées les premières
		return [...points, ...noms, ...numeros];
	}

	function reglerCalques() {
		if (!carte || anonyme) return;
		const visible = (v: boolean) => (v ? 'visible' : 'none');
		for (const g of groupes) {
			carte.setLayoutProperty(`petit-${g}`, 'visibility', visible(calques.numero));
			carte.setLayerZoomRange(`petit-${g}`, zoomSeuil(g, SEUIL.numero), calques.nom ? zoomSeuil(g, SEUIL.nom) : 24);
			carte.setLayoutProperty(`grand-${g}`, 'visibility', visible(calques.nom));
			carte.setLayoutProperty(`grand-${g}`, 'icon-image', image(calques.numero ? 'nn:' : 'm:'));
			carte.setLayoutProperty(`chef-point-${g}`, 'visibility', visible(calques.chefLieu));
			carte.setLayoutProperty(`chef-nom-${g}`, 'visibility', visible(calques.chefLieu));
		}
	}

	// ---------- Dessin ----------
	// Les formes sont calculées une fois ; seules les couleurs changent ensuite (réponse choisie, correction)
	let formes: ReturnType<typeof contour<object>>[] | undefined;
	let teintes = '';
	function territoires() {
		formes ??= CODES.map((code) => contour(code, {}));
		const blanc = css('--map-land-out'), clair = css('--map-dept-border'), gris = css('--neutral-strong');
		return collection(
			CODES.map((code, i) => {
				const teinte = resoudre(couleur(code));
				// la limite d'un département est blanche ; sur un département blanc (pas encore en jeu), elle est grise
				return { ...formes![i], properties: { code, couleur: teinte, bord: teinte.toLowerCase() === blanc.toLowerCase() ? gris : clair, om: estOutreMer(code) } };
			})
		);
	}
	function dessiner() {
		if (!carte) return;
		const terre = { 'fill-color': css('--map-land-out') };
		const cote = { 'line-color': css('--neutral'), 'line-width': 0.6 };
		const rond = { 'line-join': 'round' } as const;
		const om: Filtre = ['get', 'om'];

		carte.addSource('monde', { type: 'geojson', data: collection([surface('monde', TRACES.fond.monde, {})]) });
		carte.addSource('voisins', { type: 'geojson', data: collection([surface('voisins', TRACES.fond.voisins, {})]) });
		teintes = CODES.map(couleur).join('|');
		carte.addSource('territoires', { type: 'geojson', data: territoires() });
		if (!anonyme) carte.addSource('regions', { type: 'geojson', data: collection(Object.entries(FINS.regions).map(([code, d]) => surface('rf' + code, d, { code }))) });
		carte.addSource('surlignes', { type: 'geojson', data: collection([]) });

		const calquesCarte: AddLayerObject[] = [
			{ id: 'monde', type: 'fill', source: 'monde', paint: terre },
			{ id: 'monde-cote', type: 'line', source: 'monde', layout: rond, paint: cote },
			{ id: 'voisins', type: 'fill', source: 'voisins', paint: terre },
			{ id: 'voisins-cote', type: 'line', source: 'voisins', layout: rond, paint: cote },
			{ id: 'territoires', type: 'fill', source: 'territoires', paint: { 'fill-color': ['get', 'couleur'] } },
			{ id: 'limites', type: 'line', source: 'territoires', filter: ['!', om], layout: rond, paint: { 'line-color': ['get', 'bord'], 'line-width': 0.7 } },
			// outre-mer : un trait de la couleur du territoire, pour que les petites îles se voient
			{ id: 'limites-om', type: 'line', source: 'territoires', filter: om, layout: rond, paint: { 'line-color': ['get', 'couleur'], 'line-width': 1.2 } },
			...(anonyme ? [] : [{ id: 'regions', type: 'line', source: 'regions', layout: rond, paint: { 'line-color': css('--map-border'), 'line-width': 1.4 } } as AddLayerObject]),
			{ id: 'surlignes', type: 'line', source: 'surlignes', layout: rond, paint: { 'line-color': ['get', 'trait'], 'line-width': 2.2 } }
		];
		for (const c of calquesCarte) carte.addLayer(c);
	}

	function etiqueter() {
		if (!carte || anonyme) return;
		// les images des étiquettes sont fabriquées à la demande, quand un calque en a besoin
		carte.setMissingStyleImageResolver(async (id) => fabriquer(id));
		carte.addSource('centres', { type: 'geojson', data: collection(CODES.map((code) => point(T[code].c, { code, g: groupe(code) }))) });
		carte.addSource('chefs-lieux', { type: 'geojson', data: collection(CODES.map((code) => point(T[code].pref, { code, g: groupe(code) }))) });
		for (const c of [...reperes(), ...calquesEtiquettes()]) carte.addLayer(c);
		reglerCalques();
	}

	/** Territoire touché ; à défaut, le plus proche à moins de 8 px (petites îles). */
	function toucher(x: number, y: number) {
		if (!carte || !onchoix) return;
		const layers = ['territoires'];
		const k = echelleDe(carte.getZoom());
		const permis = (code: string) => (!cliquables || cliquables.includes(code)) && (!tailleMin || taille(T[code].bb) * k >= tailleMin);
		const trouve = (zone: [number, number] | [[number, number], [number, number]]) => carte!.queryRenderedFeatures(zone, { layers }).map((f) => String(f.properties.code)).find(permis);
		const code = trouve([x, y]) ?? trouve([[x - 8, y - 8], [x + 8, y + 8]]);
		if (code) onchoix(code);
	}

	onMount(() => {
		let detruite = false;
		setWorkerUrl(urlTravailleur);
		const c = new Carte({
			container: conteneur,
			style: { version: 8, sources: {}, layers: [{ id: 'mer', type: 'background', paint: { 'background-color': css('--sea') } }] },
			...ajuster(cadre ?? unionBBox(CODES)),
			// des bornes sur 360° ne retiennent que les latitudes : rien n'arrête le glissé d'est en ouest
			maxBounds: BORNES_MONDE,
			renderWorldCopies: true,
			minZoom: zoomDe(kMin()) - 0.01,
			maxZoom: ZOOM_MAX,
			// carte à plat, nord en haut : ni rotation ni inclinaison
			dragRotate: false,
			pitchWithRotate: false,
			touchPitch: false,
			rollEnabled: false,
			maxPitch: 0,
			doubleClickZoom: false,
			attributionControl: false,
			pixelRatio: dpr
		});
		carte = c;
		// position à l'écran du centre d'un territoire : la carte est un canvas, les tests n'ont que cela pour le toucher
		(racine as HTMLDivElement & { pointDe?: (code: string) => [number, number] }).pointDe = (code) => {
			const p = c.project(position(...T[code].c)), r = conteneur.getBoundingClientRect();
			return [r.left + p.x, r.top + p.y];
		};
		c.touchZoomRotate.disableRotation();
		c.keyboard.disableRotation();
		c.getCanvas().setAttribute('aria-label', label);
		c.on('resize', bornes);
		c.on('zoom', limites);
		c.on('click', (e) => toucher(e.point.x, e.point.y));
		// un geste de l'utilisateur (et non le défilé, qui n'a pas d'événement d'origine) rend la main
		const geste = () => {
			if (defile) ongeste?.();
		};
		c.on('dragstart', geste);
		c.on('zoomstart', (e) => {
			if (e.originalEvent) geste();
		});
		conteneur.addEventListener('wheel', geste, { passive: true });
		if (mesure) brancherMesures(c);
		c.on('load', async () => {
			dessiner();
			limites();
			// les étiquettes sont dessinées avec la police de l'app : elle doit être chargée
			await Promise.all(['900 13px', '800 11px', '700 11px'].map((f) => document.fonts.load(`${f} ${css('--font')}`))).catch(() => {});
			if (detruite) return;
			etiqueter();
			pret = true;
		});
		return () => {
			detruite = true;
			m.suivi = false;
			carte = undefined;
			clearTimeout(attente);
			c.remove();
		};
	});

	$effect(() => {
		const cle = CODES.map(couleur).join('|');
		if (!pret || cle === teintes) return;
		teintes = cle;
		carte?.getSource<GeoJSONSource>('territoires')?.setData(territoires());
	});

	$effect(() => {
		const data = collection(surlignes.map((s) => contour(s.code, { trait: resoudre(s.trait) })));
		if (pret) carte?.getSource<GeoJSONSource>('surlignes')?.setData(data);
	});

	$effect(() => {
		void [calques.numero, calques.nom, calques.chefLieu];
		if (pret) reglerCalques();
	});

	// ---------- Défilé (prop `defile`) ----------
	/** Degrés de longitude par seconde : un tour du globe en deux minutes. */
	const VITESSE_DEFILE = 3;
	$effect(() => {
		const c = carte;
		if (!pret || !c || !defile) return;
		clearTimeout(attente);
		c.stop();
		// déjà à la bonne hauteur (retour d'une autre page) : le défilé reprend sans attendre
		if (c.getZoom() - zoomDe(kMin()) > 0.01) c.easeTo({ zoom: zoomDe(kMin()), duration: 700 });
		// mouvement réduit demandé au système : la vue d'ensemble, immobile
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let image = 0, avant = 0;
		const pas = (t: number) => {
			image = requestAnimationFrame(pas);
			const dt = Math.min(t - avant, 50);
			avant = t;
			if (c.isMoving()) return; // la prise de hauteur d'abord
			const centre = c.getCenter();
			c.jumpTo({ center: [((centre.lng + (VITESSE_DEFILE * dt) / 1000 + 540) % 360) - 180, centre.lat] });
		};
		image = requestAnimationFrame(pas);
		return () => cancelAnimationFrame(image);
	});

	// ---------- Diagnostic de fluidité (prop `mesure`) ----------
	/*
	 * Images par seconde et pire intervalle entre deux images pendant le geste. Ce qui peut encore
	 * bloquer, c'est l'arrivée des tuiles du nouveau zoom :
	 * le suivi continue donc après le geste, jusqu'à ce que la carte soit au repos (« ensuite »).
	 */
	let hud: HTMLPreElement | undefined = $state();
	let materiel = '';
	const m = { debut: 0, duree: 0, images: 0, pire: 0, longues: 0, rendus: 0, apres: 0, dernier: 0, geste: false, suivi: false };
	function tic() {
		if (!m.suivi) return;
		const n = performance.now(), dt = n - m.dernier;
		m.dernier = n;
		if (m.geste) {
			m.images++;
			m.pire = Math.max(m.pire, dt);
			if (dt > 34) m.longues++;
		} else m.apres = Math.max(m.apres, dt);
		requestAnimationFrame(tic);
	}
	function brancherMesures(c: Carte) {
		c.on('movestart', () => {
			const n = performance.now(), enCours = m.suivi;
			Object.assign(m, { debut: n, duree: 0, images: 0, pire: 0, longues: 0, rendus: 0, apres: 0, dernier: n, geste: true, suivi: true });
			if (!enCours) requestAnimationFrame(tic);
		});
		c.on('render', () => {
			if (m.geste) m.rendus++;
		});
		c.on('moveend', () => {
			m.geste = false;
			m.duree = performance.now() - m.debut;
			afficher();
		});
		c.on('idle', () => {
			m.suivi = false;
			afficher();
		});
		const gl = c.getCanvas().getContext('webgl2') ?? c.getCanvas().getContext('webgl');
		const ext = gl?.getExtension('WEBGL_debug_renderer_info');
		// le nom de la carte graphique dit si le dessin est bien matériel (« SwiftShader » : il ne l'est pas)
		const nom = String((gl && ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || 'carte graphique inconnue');
		materiel = nom.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 48);
	}
	function afficher() {
		if (!hud || !carte) return;
		const z = carte.getZoom();
		hud.textContent =
			`geste ${m.duree.toFixed(0)} ms · ${((m.images * 1000) / Math.max(m.duree, 1)).toFixed(0)} img/s · pire ${m.pire.toFixed(0)} ms\n` +
			`rendus ${m.rendus} · plus de 34 ms : ${m.longues} · ensuite, pire ${m.apres.toFixed(0)} ms\n` +
			`MapLibre · zoom ${z.toFixed(2)} · k ${echelleDe(z).toFixed(2)} · dpr ${carte.getPixelRatio()}\n${materiel}`;
	}
</script>

<div class="carte" bind:this={racine} data-codes={cliquables?.join(' ')} data-pret={pret}>
	<div class="gl" bind:this={conteneur}></div>
	{#if mesure}<pre class="hud" bind:this={hud}>mesures : bougez la carte</pre>{/if}
</div>

<style>
	.carte { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--sea); }
	.gl { position: absolute; inset: 0; }
	.hud { position: absolute; left: 8px; right: 8px; bottom: 60px; width: fit-content; margin: 0; padding: 6px 8px; border-radius: var(--r-sm); background: var(--ink); color: var(--white); font-size: var(--fs-xs); line-height: 1.4; white-space: pre-wrap; pointer-events: none; opacity: 0.85; }
</style>
