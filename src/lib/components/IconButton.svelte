<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon, { type NomIcone } from './Icon.svelte';

	let {
		icone,
		label,
		taille = 'md',
		href,
		children,
		class: classe = '',
		...reste
	}: { icone?: NomIcone; label: string; taille?: 'md' | 'sm' | 'xs'; href?: string; children?: Snippet; class?: string } & HTMLButtonAttributes & HTMLAnchorAttributes = $props();
	const classes = $derived(`btn-icon ${taille === 'md' ? '' : 'is-' + taille} ${classe}`);
	const px = $derived(taille === 'md' ? 20 : taille === 'sm' ? 16 : 14);
</script>

{#snippet contenu()}
	{#if icone}<Icon nom={icone} taille={px} />{:else if children}{@render children()}{/if}
{/snippet}

{#if href}
	<a class={classes} {href} aria-label={label} {...reste as HTMLAnchorAttributes}>{@render contenu()}</a>
{:else}
	<button type="button" class={classes} aria-label={label} {...reste as HTMLButtonAttributes}>{@render contenu()}</button>
{/if}

<style>
	button:disabled { opacity: 0.3; }
</style>
