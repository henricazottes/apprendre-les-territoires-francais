<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		type = 'checkbox',
		coche = false,
		desactive = false,
		large = false,
		onchange,
		children
	}: { type?: 'checkbox' | 'radio'; coche?: boolean; desactive?: boolean; large?: boolean; onchange?: () => void; children: Snippet } = $props();
</script>

<button type="button" class={['choice-row', { 'is-checked': coche, large }]} role={type} aria-checked={coche} disabled={desactive} onclick={onchange}>
	{#if type === 'radio'}<span class="radio"></span>{:else}<span class="checkbox">{coche ? '✓' : ''}</span>{/if}
	{@render children()}
</button>

<style>
	.choice-row { width: 100%; text-align: left; color: var(--ink); font-family: inherit; }
	.choice-row:disabled { opacity: 0.4; }
	.large { grid-column: span 2; }
	.checkbox { font-size: var(--fs-sm); font-weight: 900; line-height: 1; }
</style>
