<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconButton from './IconButton.svelte';

	/** La croix quitte un mode ; la flèche revient d'une sous-page. */
	let {
		titre,
		retour = 'fleche',
		href,
		onretour,
		labelRetour,
		apresTitre,
		action
	}: {
		titre: string;
		retour?: 'fleche' | 'croix' | 'aucun';
		href?: string;
		onretour?: () => void;
		labelRetour?: string;
		apresTitre?: Snippet;
		action?: Snippet;
	} = $props();
</script>

<header class="header">
	{#if retour !== 'aucun'}
		<IconButton icone={retour === 'croix' ? 'croix' : 'retour'} label={labelRetour ?? (retour === 'croix' ? 'Fermer' : 'Retour')} {href} onclick={onretour} />
	{/if}
	<h1 class="page-title">{titre}{#if apresTitre}{@render apresTitre()}{/if}</h1>
	{#if action}{@render action()}{/if}
</header>

<style>
	.page-title { display: flex; align-items: center; gap: var(--sp-2); }
</style>
