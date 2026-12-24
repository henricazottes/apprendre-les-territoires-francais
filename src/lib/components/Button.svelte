<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Variante = 'primary' | 'secondary' | 'dark' | 'danger' | 'link' | 'training' | 'quizz' | 'explorer';
	let {
		variante = 'primary',
		href,
		children,
		class: classe = '',
		...reste
	}: { variante?: Variante; href?: string; children: Snippet; class?: string } & HTMLButtonAttributes & HTMLAnchorAttributes = $props();
</script>

{#if href}
	<a class="btn btn-{variante} {classe}" {href} {...reste as HTMLAnchorAttributes}>{@render children()}</a>
{:else}
	<button type="button" class="btn btn-{variante} {classe}" {...reste as HTMLButtonAttributes}>{@render children()}</button>
{/if}

<style>
	/* comme un lien .btn, un bouton occupe toute la largeur disponible */
	button { width: 100%; }
	button:disabled { opacity: 0.45; }
</style>
