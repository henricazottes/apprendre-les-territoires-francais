<script lang="ts">
	/**
	 * Toutes les cartes de l'app. Chaque territoire est un <path> portant son code :
	 * il se colore et se rend cliquable sans image supplémentaire.
	 * Les couleurs arrivent par les props (variables du thème ou couleurs de région des données).
	 */
	import { flushSync, onMount, untrack } from 'svelte';
	import { select } from 'd3-selection';
	import { zoom as d3zoom, zoomIdentity, type D3ZoomEvent, type ZoomBehavior } from 'd3-zoom';
	import 'd3-transition';
	import { detail, niveau, tracer, tracerTout } from '#lib/data/detail.ts';
	import { HEXAGONE, PETITE_COURONNE, TRACES, estOutreMer, territoire, unionBBox, type BBox } from '#lib/data/index.ts';

	type Calques = { numero: boolean; nom: boolean; chefLieu: boolean };

	let {
		codes = HEXAGONE,
		couleur,
		fond = false,
		interactif = false,
		cadre,
		marge = 0.06,
		retrait = { haut: 0, bas: 0 },
		contoursRegions = false,
		regionsCompletes = [],
		enJeu = null,
		surlignes = [],
		cercles = [],
		etiquettes = 'aucune',
		etiquetesPour = null,
		calques = { numero: true, nom: true, chefLieu: true },
		cliquables = null,
		tailleMin = 0,
		nommer = false,
		mesure = false,
		label = 'Carte',
		onchoix,
		auMin = $bindable(false),
		auMax = $bindable(false)
	}: {
		codes?: string[];
		couleur: (code: string) => string;
		/** Mer, monde et pays voisins (Explorer) */
		fond?: boolean;
		interactif?: boolean;
		/** Zone à cadrer ; par défaut, l'ensemble des territoires dessinés */
		cadre?: BBox;
		marge?: number;
		/** Hauteur masquée en haut et en bas (en-tête, tiroir) : le cadrage l'évite */
		retrait?: { haut: number; bas: number };
		contoursRegions?: boolean;
		/** Régions entourées de turquoise avec une coche (Profil) */
		regionsCompletes?: string[];
		/** Carte de question : seuls ces territoires ont des contours, le reste est blanc */
		enJeu?: string[] | null;
		/** Territoires entourés par-dessus tout (sélection, correction) */
		surlignes?: { code: string; trait: string }[];
		/** Territoires signalés par un cercle (position d'un territoire d'outre-mer sur le globe) */
		cercles?: string[];
		etiquettes?: 'aucune' | 'numeros' | 'explorer';
		etiquetesPour?: string[] | null;
		calques?: Calques;
		cliquables?: Set<string> | 'tous' | null;
		/** Taille à l'écran (px) sous laquelle un territoire n'est pas sélectionnable */
		tailleMin?: number;
		/** Donne le nom du territoire aux lecteurs d'écran (jamais dans une question) */
		nommer?: boolean;
		/** Affiche des mesures de fluidité (diagnostic) */
		mesure?: boolean;
		label?: string;
		onchoix?: (code: string) => void;
		auMin?: boolean;
		auMax?: boolean;
	} = $props();

	let conteneur: HTMLDivElement;
	let svg: SVGSVGElement;
	let w = $state(0);
	let h = $state(0);
	let t = $state({ k: 1, x: 0, y: 0 });
	let comportement: ZoomBehavior<HTMLDivElement, unknown> | null = null;

	/*
	 * Fluidité : pendant un geste, la carte n'est pas redessinée. Le dessin en place est déplacé
	 * et mis à l'échelle par une transformation CSS (travail de la carte graphique seulement),
	 * puis redessiné net une fois le geste fini. `t` est la vue dessinée, `vif` la vue du geste.
	 * Le dessin déborde du cadre (ox, oy) pour qu'un glissé ne découvre pas de vide.
	 */
	let vif = { k: 1, x: 0, y: 0 };
	let dernierDessin = 0;
	const ox = $derived(interactif ? Math.round(w * 0.3) : 0);
	const oy = $derived(interactif ? Math.round(h * 0.3) : 0);

	function dessiner() {
		const t0 = performance.now();
		if (vif.k !== t.k || vif.x !== t.x || vif.y !== t.y) {
			t = vif;
			flushSync();
		}
		svg.style.transform = '';
		dernierDessin = performance.now();
		if (mesure) {
			m.redessins++;
			m.js = Math.max(m.js, dernierDessin - t0);
		}
		requestAnimationFrame(() => requestAnimationFrame(() => {
			cout = performance.now() - t0;
			if (mesure) {
				m.image = Math.max(m.image, cout);
				afficher();
			}
		}));
	}
	let cout = 60;
	let attente: ReturnType<typeof setTimeout> | undefined;

	// ---------- Diagnostic de fluidité (prop `mesure`) ----------
	let hud: HTMLPreElement | undefined = $state();
	const m = { debut: 0, duree: 0, images: 0, pire: 0, dernier: 0, actif: false, redessins: 0, js: 0, image: 0 };
	function tic() {
		if (!m.actif) return;
		const n = performance.now();
		m.images++;
		m.pire = Math.max(m.pire, n - m.dernier);
		m.dernier = n;
		requestAnimationFrame(tic);
	}
	function debutGeste() {
		clearTimeout(attente);
		if (!mesure) return;
		const n = performance.now();
		Object.assign(m, { debut: n, duree: 0, images: 0, pire: 0, dernier: n, actif: true, redessins: 0, js: 0, image: 0 });
		requestAnimationFrame(tic);
	}
	function finGeste() {
		if (mesure && m.actif) {
			m.actif = false;
			m.duree = performance.now() - m.debut;
		}
		// le dessin net attend un court répit : un geste qui s'enchaîne n'est pas gêné
		clearTimeout(attente);
		attente = setTimeout(dessiner, 90);
	}
	function afficher() {
		if (!hud) return;
		const traces = [...svg.querySelectorAll('path')];
		const car = traces.reduce((s, p) => s + (p.getAttribute('d')?.length ?? 0), 0);
		const duree = m.duree || performance.now() - m.debut;
		hud.textContent =
			`geste ${duree.toFixed(0)} ms · ${((m.images * 1000) / Math.max(duree, 1)).toFixed(0)} img/s · pire ${m.pire.toFixed(0)} ms\n` +
			`redessins ${m.redessins} · js ${m.js.toFixed(0)} ms · image ${m.image.toFixed(0)} ms\n` +
			`niveau ${niv} · ${traces.length} tracés · ${(car / 1000).toFixed(0)} k car. · k ${t.k.toFixed(2)}`;
	}

	function suivre(e: D3ZoomEvent<HTMLDivElement, unknown>) {
		vif = { k: e.transform.k, x: e.transform.x, y: e.transform.y };
		const s = vif.k / t.k;
		const tx = vif.x - s * t.x + ox * (1 - s), ty = vif.y - s * t.y + oy * (1 - s);
		// Le dessin en place ne suffit plus (trop agrandi, ou bord découvert) : on redessine, sans excès
		const flou = s > 2.5 || s < 0.4;
		const decouvert = s >= 1 && (tx - ox > 0 || ty - oy > 0 || tx - ox + s * (w + 2 * ox) < w || ty - oy + s * (h + 2 * oy) < h);
		if ((flou || decouvert) && e.sourceEvent && performance.now() - dernierDessin > 700) dessiner();
		else svg.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
	}

	const T = TRACES.territoires;
	const zone = $derived(cadre ?? unionBBox(codes));

	function ajuster(bb: BBox, bas = retrait.bas): { k: number; x: number; y: number } {
		const hh = Math.max(1, h - retrait.haut - bas);
		const bw = Math.max(bb[2] - bb[0], 0.001), bh = Math.max(bb[3] - bb[1], 0.001);
		let k = Math.min(w / bw, hh / bh) * (1 - 2 * marge);
		if (fond) k = Math.max(k, kMin());
		return { k, x: w / 2 - k * (bb[0] + bb[2]) / 2, y: retrait.haut + hh / 2 - k * (bb[1] + bb[3]) / 2 };
	}
	// Explorer : le dézoom s'arrête quand le monde tient en hauteur
	const kMin = () => (fond ? h / (TRACES.monde[3] - TRACES.monde[1]) : 0);

	function bornes() {
		if (!comportement || !w || !h) return;
		if (fond) {
			const [x0, y0, x1, y1] = TRACES.monde;
			comportement.scaleExtent([kMin(), 400]).translateExtent([[x0, y0], [x1, y1]]);
		} else {
			const base = ajuster(zone).k;
			const [x0, y0, x1, y1] = unionBBox(codes);
			const m = Math.max(x1 - x0, y1 - y0) * 0.4;
			// le dézoom va jusqu'à voir tous les territoires dessinés, même si la zone cadrée est petite
			const tout = ajuster(unionBBox(codes)).k;
			comportement.scaleExtent([Math.min(base * 0.6, tout * 0.8), base * 14]).translateExtent([[x0 - m, y0 - m], [x1 + m, y1 + m]]);
		}
	}

	function appliquer(cible: { k: number; x: number; y: number }, anime: boolean) {
		if (!interactif || !comportement) {
			t = cible;
			return;
		}
		const tr = zoomIdentity.translate(cible.x, cible.y).scale(cible.k);
		const sel = select(conteneur);
		const doux = anime && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (doux) sel.transition().duration(450).call(comportement.transform, tr);
		else {
			// sans animation : la vue est dessinée directement
			vif = cible;
			t = cible;
			svg.style.transform = '';
			sel.call(comportement.transform, tr);
		}
	}

	export function zoomer(facteur: number) {
		if (!comportement) return;
		select(conteneur).transition().duration(200).call(comportement.scaleBy, facteur);
	}
	/** Cadre une zone ; `bas` remplace la hauteur masquée en bas (fiche ouverte). */
	export function cadrer(bb: BBox, anime = true, bas?: number) {
		appliquer(ajuster(bb, bas), anime);
	}

	onMount(() => {
		const ro = new ResizeObserver(() => {
			w = conteneur.clientWidth;
			h = conteneur.clientHeight;
		});
		ro.observe(conteneur);
		if (interactif) {
			comportement = d3zoom<HTMLDivElement, unknown>().on('start', debutGeste).on('zoom', suivre).on('end', finGeste);
			select(conteneur).call(comportement).on('dblclick.zoom', null);
		}
		return () => {
			clearTimeout(attente);
			ro.disconnect();
		};
	});

	// (Re)cadrage : à la première mesure, puis à chaque changement de zone
	let premiere = true;
	$effect(() => {
		const bb = zone;
		if (!w || !h) return;
		untrack(() => {
			bornes();
			appliquer(ajuster(bb), !premiere);
			premiere = false;
		});
	});

	$effect(() => {
		if (!interactif || !comportement) return;
		const [min, max] = comportement.scaleExtent();
		auMin = t.k <= min * 1.001;
		auMax = t.k >= max * 0.999;
	});

	// ---------- Dessin ----------
	const jeu = $derived(enJeu ? new Set(enJeu) : null);
	/*
	 * Seuls les contours visibles sont dessinés, avec le niveau de détail de l'échelle :
	 * un dessin léger se redessine vite, sur téléphone surtout.
	 */
	const niv = $derived(niveau(t.k));
	const vue = $derived<BBox>([(-ox - t.x) / t.k, (-oy - t.y) / t.k, (w + ox - t.x) / t.k, (h + oy - t.y) / t.k]);
	const voit = (bb: BBox) => bb[2] >= vue[0] && bb[0] <= vue[2] && bb[3] >= vue[1] && bb[1] <= vue[3];
	const trace = (code: string) => tracerTout('t' + code, T[code].d, niv);
	const horsJeu = $derived(jeu ? codes.filter((c) => !jeu.has(c) && voit(T[c].bb)) : []);
	const dessines = $derived((jeu ? codes.filter((c) => jeu.has(c)) : codes).filter((c) => voit(T[c].bb)));
	const regionsVisibles = $derived(contoursRegions ? Object.entries(TRACES.regions).filter(([, r]) => voit(r.bb)) : []);
	// le fond est rogné un peu au-delà du dessin, pour que le trait de coupe reste hors champ
	const coupe = $derived<BBox>([vue[0] - 6 / t.k, vue[1] - 6 / t.k, vue[2] + 6 / t.k, vue[3] + 6 / t.k]);
	const fondMonde = $derived(fond ? tracer(detail('monde', TRACES.fond.monde), niv, coupe, 1.2 / t.k) : '');
	const fondVoisins = $derived(fond ? tracer(detail('voisins', TRACES.fond.voisins), niv, coupe, 1.2 / t.k) : '');
	const traceRegion = (code: string, d: string) => (interactif ? tracer(detail('r' + code, d), niv, coupe) : tracerTout('r' + code, d, niv));

	const taille = (code: string) => {
		const bb = T[code].bb;
		return Math.sqrt((bb[2] - bb[0]) * (bb[3] - bb[1])) * t.k;
	};
	const peutChoisir = (code: string) =>
		!!onchoix && cliquables !== null && (cliquables === 'tous' || cliquables.has(code)) && (!tailleMin || Math.max(T[code].bb[2] - T[code].bb[0], T[code].bb[3] - T[code].bb[1]) * t.k >= tailleMin);

	function touche(e: KeyboardEvent, code: string) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			onchoix?.(code);
		}
	}

	type Etiquette = { code: string; x: number; y: number; dy: number; numero: boolean; nom: string | null };
	type Boite = [number, number, number, number];
	const croise = (a: Boite, b: Boite) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
	const LARGEUR_LETTRE = 6.4; // largeur moyenne d'une lettre des étiquettes, en pixels écran
	const montreChefLieu = (code: string) => etiquettes === 'explorer' && calques.chefLieu && taille(code) > 120;

	/** Étiquettes des territoires et de leurs chefs-lieux, placées pour ne pas se chevaucher. */
	const placement = $derived.by(() => {
		const territoires: (Etiquette & { boite: Boite })[] = [];
		const chefsLieux: { code: string; x: number; y: number; nom: string; dx: number; dy: number; ancre: string }[] = [];
		if (etiquettes === 'aucune' || !w) return { territoires, chefsLieux };
		for (const code of codes) {
			const [x, y] = T[code].c;
			if (etiquettes === 'numeros') {
				const voulu = etiquetesPour ? etiquetesPour.includes(code) : !PETITE_COURONNE.includes(code) && !estOutreMer(code);
				if (voulu) territoires.push({ code, x, y, dy: 0, numero: true, nom: null, boite: [0, 0, 0, 0] });
				continue;
			}
			const s = taille(code);
			if (s < 17) continue;
			// hors de l'écran : inutile de le dessiner
			const px = x * t.k + t.x, py = y * t.k + t.y;
			if (px < -80 - ox || px > w + 80 + ox || py < -40 - oy || py > h + 40 + oy) continue;
			const nom = calques.nom && s > 74 ? territoire(code).nom : null;
			if (!calques.numero && !nom) continue;
			const demi = Math.max(nom ? (nom.length * LARGEUR_LETTRE) / 2 : 0, 12) + 2;
			const haut = calques.numero && nom ? -16 : -9, bas = calques.numero && nom ? 15 : 9;
			// le point du chef-lieu ne doit pas se retrouver sous l'étiquette : elle s'écarte
			let dy = 0;
			if (montreChefLieu(code)) {
				const qx = T[code].pref[0] * t.k + t.x, qy = T[code].pref[1] * t.k + t.y;
				if (Math.abs(qx - px) < demi + 6 && qy > py + haut - 6 && qy < py + bas + 6) dy = qy >= py ? qy - 8 - bas - py : qy + 8 - haut - py;
			}
			territoires.push({ code, x, y, dy, numero: calques.numero, nom, boite: [px - demi, py + dy + haut, px + demi, py + dy + bas] });
		}
		if (etiquettes !== 'explorer') return { territoires, chefsLieux };
		const prises: Boite[] = territoires.map((e) => e.boite);
		for (const code of codes) {
			if (!montreChefLieu(code)) continue;
			const [x, y] = T[code].pref;
			const px = x * t.k + t.x, py = y * t.k + t.y;
			if (px < -60 - ox || px > w + 60 + ox || py < -30 - oy || py > h + 30 + oy) continue;
			const nom = territoire(code).chefLieu;
			const l = nom.length * LARGEUR_LETTRE;
			const essais: { dx: number; dy: number; ancre: string; boite: Boite }[] = [
				{ dx: 0, dy: 14, ancre: 'middle', boite: [px - l / 2, py + 4, px + l / 2, py + 17] },
				{ dx: 0, dy: -7, ancre: 'middle', boite: [px - l / 2, py - 18, px + l / 2, py - 4] },
				{ dx: 7, dy: 4, ancre: 'start', boite: [px + 5, py - 7, px + 7 + l, py + 7] },
				{ dx: -7, dy: 4, ancre: 'end', boite: [px - 7 - l, py - 7, px - 5, py + 7] }
			];
			const choix = essais.find((e) => !prises.some((b) => croise(e.boite, b))) ?? essais[0];
			prises.push(choix.boite, [px - 4, py - 4, px + 4, py + 4]);
			chefsLieux.push({ code, x, y, nom, dx: choix.dx, dy: choix.dy, ancre: choix.ancre });
		}
		return { territoires, chefsLieux };
	});
	const etiquettesVisibles = $derived(placement.territoires);
	const chefsLieuxVisibles = $derived(placement.chefsLieux);

	// Vue monde : les territoires d'outre-mer, trop petits, sont entourés et numérotés
	const reperes = $derived.by(() => {
		if (!fond || etiquettes !== 'explorer') return [];
		const petits = codes.filter((c) => estOutreMer(c) && taille(c) < 17);
		const antilles = ['971', '972', '977', '978'].every((c) => petits.includes(c));
		return petits.map((code) => {
			let texte: string | null = code, dx = 11, dy = 4, ancre = 'start';
			if (antilles) {
				if (code === '971') { texte = '971 · 972'; dx = -11; dy = 6; ancre = 'end'; }
				else if (code === '977') { texte = '977 · 978'; dx = -11; dy = -8; ancre = 'end'; }
				else if (code === '972' || code === '978') texte = null;
			}
			if (code === '976') { dx = -11; ancre = 'end'; }
			return { code, x: T[code].c[0], y: T[code].c[1], texte, dx, dy, ancre };
		});
	});

	const u = $derived(1 / t.k); // un pixel écran, en unités de la carte
</script>

<div class={['carte', { interactif, mer: fond }]} bind:this={conteneur}>
	<svg bind:this={svg} width={w + 2 * ox} height={h + 2 * oy} style:left="{-ox}px" style:top="{-oy}px" role="group" aria-label={label}>
		{#if w && h}
			<g transform="translate({t.x + ox},{t.y + oy}) scale({t.k})" style:--u={u}>
				{#if fond}
					<rect class="mer" x={TRACES.monde[0] - 2000} y={TRACES.monde[1] - 2000} width={TRACES.monde[2] - TRACES.monde[0] + 4000} height={TRACES.monde[3] - TRACES.monde[1] + 4000} />
					<path class="terre" d={fondMonde} />
					<path class="terre voisin" d={fondVoisins} />
				{/if}

				{#each horsJeu as code (code)}
					<path class="hors-jeu" d={trace(code)} />
				{/each}
				{#if jeu}
					{#each dessines as code (code)}
						<path class="bord-zone" d={trace(code)} />
					{/each}
				{/if}
				{#each dessines as code (code)}
					{const choix = $derived(peutChoisir(code))}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<path
						class={['territoire', { om: estOutreMer(code), cliquable: choix }]}
						data-code={code}
						d={trace(code)}
						style:fill={couleur(code)}
						style:stroke={estOutreMer(code) ? couleur(code) : undefined}
						role={choix ? 'button' : undefined}
						tabindex={choix ? 0 : undefined}
						aria-label={choix ? (nommer ? `${territoire(code).code} ${territoire(code).nom}` : 'territoire') : undefined}
						onclick={choix ? () => onchoix?.(code) : undefined}
						onkeydown={choix ? (e) => touche(e, code) : undefined}
					/>
				{/each}

				{#each regionsVisibles as [code, r] (code)}
					<path class={['region', { complete: regionsCompletes.includes(code) }]} d={traceRegion(code, r.d)} />
				{/each}
				{#each regionsVisibles.filter(([c]) => regionsCompletes.includes(c)) as [code, r] (code)}
					<path class="region complete dessus" d={traceRegion(code, r.d)} />
					<g transform="translate({r.c[0]},{r.c[1]}) scale({u})">
						<circle class="coche-fond" r="10" />
						<path class="coche" d="M-4.5 0.5l3 3 6-6.5" />
					</g>
				{/each}

				{#each surlignes as s (s.code)}
					<path class="surligne" d={trace(s.code)} style:stroke={s.trait} />
				{/each}

				{#each cercles as c (c)}
					<g transform="translate({T[c].c[0]},{T[c].c[1]}) scale({u})" class="cercle"><circle r="9" /></g>
				{/each}

				{#each reperes as r (r.code)}
					<g transform="translate({r.x},{r.y}) scale({u})" class="repere">
						<circle r="7" />
						{#if r.texte}<text x={r.dx} y={r.dy} style:text-anchor={r.ancre}>{r.texte}</text>{/if}
					</g>
				{/each}

				{#each chefsLieuxVisibles as p (p.code)}
					<g transform="translate({p.x},{p.y}) scale({u})" class="chef-lieu">
						<circle r="3" />
						<text x={p.dx} y={p.dy} style:text-anchor={p.ancre}>{p.nom}</text>
					</g>
				{/each}

				{#each etiquettesVisibles as e (e.code)}
					<g transform="translate({e.x},{e.y}) scale({u}) translate(0,{e.dy})" class={['etiquette', { petite: etiquettes === 'numeros' }]}>
						{#if e.numero}<text class="numero" y={e.nom ? -3 : 4}>{e.code}</text>{/if}
						{#if e.nom}<text class="nom" y={e.numero ? 11 : 4}>{e.nom}</text>{/if}
					</g>
				{/each}
			</g>
		{/if}
	</svg>
	{#if mesure}<pre class="hud" bind:this={hud}>mesures : bougez la carte</pre>{/if}
</div>

<style>
	.carte { position: relative; width: 100%; height: 100%; overflow: hidden; }
	svg { display: block; position: relative; }
	.carte.mer { background: var(--sea); }
	.hud { position: absolute; left: 8px; bottom: 60px; margin: 0; padding: 6px 8px; border-radius: var(--r-sm); background: var(--ink); color: var(--white); font-size: var(--fs-xs); line-height: 1.4; pointer-events: none; opacity: 0.85; }
	.interactif { touch-action: none; cursor: grab; }
	/* le dessin est une couche à part : la déplacer pendant un geste ne coûte aucun redessin */
	.interactif svg { position: absolute; transform-origin: 0 0; will-change: transform; }
	/* Épaisseurs de trait en pixels écran : --u vaut un pixel, en unités de la carte */

	.mer { fill: var(--sea); }
	.terre { fill: var(--map-land-out); stroke: var(--neutral); stroke-width: calc(0.6px * var(--u)); stroke-linejoin: round; }

	.territoire { stroke: var(--map-dept-border); stroke-width: calc(0.7px * var(--u)); stroke-linejoin: round; transition: fill 0.15s; }
	.territoire.om { stroke-width: calc(1.2px * var(--u)); }
	.territoire.cliquable { cursor: pointer; }
	.territoire:focus-visible { outline: none; stroke: var(--info); stroke-width: calc(3px * var(--u)); }

	/* Carte de question : le reste de la France est blanc et sans contour */
	.hors-jeu { fill: var(--map-land-out); stroke: var(--map-land-out); stroke-width: calc(0.6px * var(--u)); }
	/* Frontière de la zone en jeu : un trait épais sous les territoires, dont seul l'extérieur dépasse */
	.bord-zone { fill: none; stroke: var(--map-border); stroke-width: calc(3.5px * var(--u)); stroke-linejoin: round; }

	.region { fill: none; stroke: var(--map-border); stroke-width: calc(1.4px * var(--u)); stroke-linejoin: round; pointer-events: none; }
	.region.complete.dessus { stroke: var(--teal-ink); stroke-width: calc(2.4px * var(--u)); }
	.coche-fond { fill: var(--teal-ink); }
	.coche { fill: none; stroke: var(--white); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }

	.surligne { fill: none; stroke-width: calc(2.2px * var(--u)); stroke-linejoin: round; pointer-events: none; }

	text { font-family: var(--font); text-anchor: middle; fill: var(--ink); pointer-events: none; user-select: none; }
	.etiquette .numero { font-size: var(--fs-sm); font-weight: 900; }
	.etiquette .nom { font-size: var(--fs-xs); font-weight: 800; paint-order: stroke; stroke: var(--white); stroke-width: 2.5px; stroke-opacity: 0.7; }
	.etiquette.petite .numero { font-size: calc(var(--fs-xs) * 0.8); font-weight: 800; }
	.chef-lieu circle { fill: var(--ink); stroke: var(--white); stroke-width: 1.2; }
	.chef-lieu text { font-size: var(--fs-xs); font-weight: 700; fill: var(--muted); paint-order: stroke; stroke: var(--white); stroke-width: 2.5px; stroke-opacity: 0.7; }
	.cercle circle { fill: none; stroke: var(--accent); stroke-width: 3; }
	.repere circle { fill: none; stroke: var(--ocean); stroke-width: 1.6; }
	.repere text { font-size: var(--fs-xs); font-weight: 800; paint-order: stroke; stroke: var(--white); stroke-width: 3px; }
</style>
