<script lang="ts">
	/** Illustration du splash et du chargement : l'Hexagone entouré des 11 territoires d'outre-mer. */
	import { HEXAGONE, OUTRE_MER, TRACES, unionBBox } from '#lib/data/index.ts';

	let { clair = false, taille = 300 }: { clair?: boolean; taille?: number } = $props();

	const vue = (codes: string[]) => {
		const [x0, y0, x1, y1] = unionBBox(codes);
		const m = Math.max(x1 - x0, y1 - y0) * 0.05;
		return `${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`;
	};
	const rayon = $derived(taille * 0.42);
	const petit = $derived(taille * 0.13);
</script>

<div class={['ronde', { clair }]} style:width="{taille}px" style:height="{taille}px" aria-hidden="true">
	{#each OUTRE_MER as code, i (code)}
		{const a = $derived((i / OUTRE_MER.length) * 2 * Math.PI - Math.PI / 2)}
		<svg class="bob" viewBox={vue([code])} style:width="{petit}px" style:height="{petit}px" style:left="{taille / 2 + rayon * Math.cos(a) - petit / 2}px" style:top="{taille / 2 + rayon * Math.sin(a) - petit / 2}px" style:animation-delay="{-i * 0.13}s">
			<path d={TRACES.territoires[code].d} />
		</svg>
	{/each}
	<svg class="bob france" viewBox={vue(HEXAGONE)} style:width="{taille * 0.56}px" style:height="{taille * 0.56}px" style:left="{taille * 0.22}px" style:top="{taille * 0.22}px">
		{#each HEXAGONE as code (code)}<path d={TRACES.territoires[code].d} />{/each}
	</svg>
</div>

<style>
	.ronde { position: relative; }
	svg { position: absolute; overflow: visible; }
	path { fill: var(--accent); stroke: var(--accent); stroke-width: 1.5; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
	.clair path { fill: var(--surface); stroke: var(--surface); }
	.bob { animation: bob 1.2s ease-in-out infinite; }
	@keyframes bob { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-8px) scale(1.04); } }
</style>
