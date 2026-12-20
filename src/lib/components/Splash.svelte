<script lang="ts">
	import Button from './Button.svelte';
	import Ronde from './Ronde.svelte';

	// Premier lancement : l'écran reste affiché avec un bouton, au lieu des points de chargement
	let { ondemarrer }: { ondemarrer?: () => void } = $props();
</script>

<div class="screen splash">
	<Ronde clair />
	<div class="titre">
		<div class="petit">Apprendre les</div>
		<h1>Territoires<br />Français</h1>
	</div>
	{#if ondemarrer}
		<div class="bas"><Button variante="secondary" onclick={ondemarrer}>Démarrer</Button></div>
	{:else}
		<div class="points" aria-hidden="true"><span></span><span></span><span></span></div>
	{/if}
</div>

<style>
	.splash { background: var(--accent); color: var(--white); align-items: center; justify-content: center; gap: 32px; padding: 32px 28px; max-width: none; }
	.titre { text-align: center; }
	.petit { font-size: var(--fs-lg); font-weight: 800; letter-spacing: 0.02em; opacity: 0.95; }
	h1 { margin-top: 2px; font-size: var(--fs-hero); font-weight: 900; line-height: 1.05; }
	.bas { position: absolute; left: var(--page-x); right: var(--page-x); bottom: calc(32px + env(safe-area-inset-bottom)); max-width: 448px; margin: 0 auto; }
	.points { position: absolute; bottom: 48px; display: flex; gap: var(--sp-2); }
	.points span { width: 10px; height: 10px; border-radius: 50%; background: var(--surface); animation: clignote 1.2s ease-in-out infinite; }
	.points span:nth-child(2) { animation-delay: 0.2s; }
	.points span:nth-child(3) { animation-delay: 0.4s; }
	@keyframes clignote { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
</style>
