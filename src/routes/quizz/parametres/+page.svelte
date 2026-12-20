<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Header from '#lib/components/Header.svelte';
	import Parametres from '#lib/components/Parametres.svelte';
	import { parametresValides } from '#lib/domain/questions.ts';
	import { etat, majReglages } from '#lib/etat.svelte.ts';

	const p = $derived(etat.reglages.quizz);
	const pret = $derived(parametresValides(p) && etat.reglages.selectionQuizz.length > 0);
</script>

<div class="screen">
	<Header titre="Paramètres" href="/quizz" />
	<div class="contenu">
		<Parametres valeur={p} onchange={({ tailleLot: _l, seuil: _s, ...patch }) => majReglages({ quizz: { ...p, ...patch } })} />
		{#if pret}
			<Button class="bas" href="/quizz?creer=1">Créer</Button>
		{:else}
			<Button class="bas" disabled>Créer</Button>
		{/if}
	</div>
</div>

<style>
	.contenu { flex: 1; display: flex; flex-direction: column; gap: var(--sp-3); padding: 0 var(--page-x) var(--sp-6); }
	.contenu :global(.bas) { margin-top: auto; }
</style>
