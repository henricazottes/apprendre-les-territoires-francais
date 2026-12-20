<script lang="ts" generics="T extends string">
	let { options, valeur, onchange, label }: { options: { valeur: T; libelle: string }[]; valeur: T; onchange: (v: T) => void; label: string } = $props();
</script>

<div class="segmented" role="radiogroup" aria-label={label}>
	{#each options as o (o.valeur)}
		<button type="button" role="radio" aria-checked={o.valeur === valeur} class={{ 'is-active': o.valeur === valeur }} onclick={() => onchange(o.valeur)}>{o.libelle}</button>
	{/each}
</div>

<style>
	button { border: 0; background: none; font-family: inherit; }
</style>
