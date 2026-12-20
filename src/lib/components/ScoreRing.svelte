<script lang="ts">
	let { score, total }: { score: number; total: number } = $props();
	const PERIMETRE = 2 * Math.PI * 74;
	const part = $derived(total ? score / total : 0);
</script>

<div class="anneau">
	<svg width="160" height="160" viewBox="0 0 160 160" aria-hidden="true">
		<circle class="piste" cx="80" cy="80" r="74" fill="none" stroke-width="12" />
		<circle class="score" cx="80" cy="80" r="74" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="{PERIMETRE} {PERIMETRE}" style="--vide: {PERIMETRE}; --fin: {PERIMETRE * (1 - part)}" />
	</svg>
	<div class="valeur">{score}<span>/{total}</span></div>
</div>

<style>
	.anneau { position: relative; width: 160px; height: 160px; margin: 0 auto; border-radius: 50%; background: var(--surface); display: flex; align-items: center; justify-content: center; }
	svg { position: absolute; inset: 0; transform: rotate(-90deg); }
	.piste { stroke: var(--accent-tint); }
	.score { stroke: var(--accent); stroke-dashoffset: var(--fin); animation: remplir 1.4s ease-out 0.2s both; }
	.valeur { position: relative; font-size: var(--fs-display); font-weight: 900; line-height: 1; }
	.valeur span { font-size: var(--fs-xl); color: var(--muted); }
	@keyframes remplir { from { stroke-dashoffset: var(--vide); } to { stroke-dashoffset: var(--fin); } }
</style>
