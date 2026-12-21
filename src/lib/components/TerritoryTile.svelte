<script lang="ts">
	/**
	 * Tuile d'un territoire : silhouette, puis numéro et nom sur un bandeau.
	 * Sert pour l'outre-mer partout, et pour « Hexagone » et « Paris » dans le sélecteur de l'Explorer.
	 */
	import { TRACES, couleurRegion, territoire, unionBBox } from '#lib/data/index.ts';

	let {
		code,
		codes,
		nom,
		bandeau = 'ocean',
		couleur = couleurRegion,
		contour,
		numero = true,
		anonyme = false,
		etiquette,
		ombre = false,
		coche = false,
		attenue = false,
		presse,
		href,
		onclick
	}: {
		/** Territoire unique… */
		code?: string;
		/** …ou groupe de territoires, avec un nom libre */
		codes?: string[];
		nom?: string;
		bandeau?: 'ocean' | 'accent' | 'neutre' | 'appris' | 'enCours' | 'oublie' | 'ok' | 'ko';
		couleur?: (code: string) => string;
		/** Couleur du contour ; par défaut, celle du territoire */
		contour?: string;
		/** Affiche le numéro au-dessus du nom */
		numero?: boolean;
		/** Question : ni numéro ni nom, pour ne pas donner la réponse */
		anonyme?: boolean;
		/** Nom lu par les lecteurs d'écran quand la tuile est anonyme */
		etiquette?: string;
		ombre?: boolean;
		coche?: boolean;
		attenue?: boolean;
		/** Tuile à cocher : état transmis aux lecteurs d'écran */
		presse?: boolean;
		href?: string;
		onclick?: () => void;
	} = $props();

	const liste = $derived(codes ?? (code ? [code] : []));
	const vb = $derived.by(() => {
		const [x0, y0, x1, y1] = unionBBox(liste);
		const m = Math.max(x1 - x0, y1 - y0) * 0.06;
		return `${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`;
	});
	const libelle = $derived(nom ?? (code ? territoire(code).nom : ''));
</script>

{#snippet contenu()}
	<svg viewBox={vb} aria-hidden="true">
		{#each liste as c (c)}
			<path d={TRACES.territoires[c].d} style:fill={couleur(c)} style:stroke={contour ?? couleur(c)} />
		{/each}
	</svg>
	{#if coche}<span class="coche">✓</span>{/if}
	{#if anonyme}
		<span class="bandeau fin {bandeau}"></span>
	{:else}
		<span class="bandeau {bandeau}">
			{#if code && numero}<span class="numero">{code}</span>{/if}
			<span class="nom">{libelle}</span>
		</span>
	{/if}
{/snippet}

{#if href}
	<a class={['tuile', { ombre, attenue }]} data-code={code} {href}>{@render contenu()}</a>
{:else if onclick}
	<button type="button" class={['tuile', { ombre, attenue }]} data-code={code} aria-pressed={presse} aria-label={etiquette} {onclick}>{@render contenu()}</button>
{:else}
	<div class={['tuile', { ombre, attenue }]}>{@render contenu()}</div>
{/if}

<style>
	.tuile { position: relative; min-width: 0; padding: 0; border: 0; border-radius: var(--r-sm); background: var(--surface); overflow: hidden; display: flex; flex-direction: column; text-decoration: none; font-family: inherit; text-align: center; color: var(--ink); }
	.tuile.ombre { box-shadow: var(--shadow-btn); }
	.tuile.attenue { opacity: 0.45; }
	svg { display: block; width: 100%; height: 44px; padding: 5px 4px 3px; box-sizing: border-box; }
	path { vector-effect: non-scaling-stroke; stroke-width: 1.2; stroke-linejoin: round; }
	.bandeau { flex: 1; align-self: stretch; padding: 3px 4px 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
	.bandeau.fin { flex: none; height: 8px; padding: 0; }
	.bandeau.ok { background: var(--ok); }
	.bandeau.ko { background: var(--ko); }
	.bandeau.ocean { background: var(--ocean); color: var(--white); }
	.bandeau.accent { background: var(--accent); color: var(--on-accent); }
	.bandeau.neutre { background: var(--st-new); color: var(--ink); }
	.bandeau.appris { background: var(--st-learned); color: var(--ink); }
	.bandeau.enCours { background: var(--st-progress); color: var(--ink); }
	.bandeau.oublie { background: var(--st-forgot); color: var(--ink); }
	.numero { font-size: var(--fs-sm); font-weight: 900; }
	.nom { font-size: var(--fs-xs); font-weight: 700; line-height: 1.15; overflow-wrap: anywhere; }
	.coche { position: absolute; right: 4px; top: 4px; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); color: var(--on-accent); font-size: var(--fs-sm); font-weight: 900; display: flex; align-items: center; justify-content: center; }
</style>
