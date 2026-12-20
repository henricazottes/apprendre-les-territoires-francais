<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import SelectionTerritoires from '#lib/components/SelectionTerritoires.svelte';
	import { CODES } from '#lib/data/index.ts';
	import { demarrerQuizz } from '#lib/db/partie.ts';
	import { maxQuestions, parametresValides } from '#lib/domain/questions.ts';
	import { decoder, encoder, lienDePartage, nouvelleGraine } from '#lib/domain/quiz.ts';
	import type { Parametres } from '#lib/domain/types.ts';
	import { etat, majReglages } from '#lib/etat.svelte.ts';
	import { partagerLien } from '#lib/partage.ts';
	import { resumeParametres } from '#lib/resume.ts';

	const selection = $derived(etat.reglages.selectionQuizz);
	let cree = $state<{ code: string; params: Parametres; nb: number } | null>(null);
	let occupe = $state(false);

	function creer() {
		if (!selection.length || !parametresValides(etat.reglages.quizz)) return;
		const p = $state.snapshot(etat.reglages.quizz) as Parametres;
		// pas plus de questions que ce que la sélection permet
		const params = { ...p, nbQuestions: Math.max(1, Math.min(p.nbQuestions, maxQuestions(selection.length, p))) };
		const code = encoder({ territoires: [...selection], params, graine: nouvelleGraine() }, CODES);
		cree = { code, params, nb: selection.length };
	}
	onMount(() => {
		// retour de l'écran des paramètres par « Créer »
		if (page.url.searchParams.get('creer')) {
			creer();
			history.replaceState(history.state, '', '/quizz');
		}
	});

	const lien = $derived(cree ? lienDePartage(location.origin, cree.code, etat.profil.prenom || null) : '');

	async function demarrer() {
		if (!cree || occupe) return;
		const q = decoder(cree.code, CODES);
		if (!q) return;
		occupe = true;
		await demarrerQuizz(q, cree.code, null, false);
		await goto('/quizz/session');
	}
</script>

<div class="screen">
	<header>
		<IconButton icone="croix" label="Fermer" href="/" />
		<h1>Quizz</h1>
		<IconButton icone="reglages" label="Paramètres du mode en cours" href="/quizz/parametres" />
	</header>
	<SelectionTerritoires {selection} onchange={(codes) => majReglages({ selectionQuizz: codes })}>
		{#snippet pied()}
			<Button disabled={!selection.length} onclick={creer}>Créer</Button>
		{/snippet}
	</SelectionTerritoires>
</div>

{#if cree}
	<Modal label="Quizz créé" centre onfermer={() => (cree = null)}>
		<IconButton class="fermer" icone="croix" taille="sm" label="Fermer" onclick={() => (cree = null)} />
		<div class="rond"><Icon nom="coche" taille={28} /></div>
		<h2>Quizz prêt !</h2>
		<div class="resume">{resumeParametres(cree.nb, cree.params)}</div>
		<div class="lien">{lien.replace(/^https?:\/\//, '')}</div>
		<div class="boutons">
			<Button disabled={occupe} onclick={demarrer}>Démarrer</Button>
			<Button variante="secondary" onclick={() => partagerLien(lien, 'Quizz sur les territoires français', 'Je vous défie sur les territoires français !')}><Icon nom="partage" />Partager</Button>
		</div>
	</Modal>
{/if}

<style>
	header { display: flex; align-items: center; gap: var(--sp-2); padding: 14px var(--page-x) 8px; }
	h1 { flex: 1; font-size: var(--fs-xl); font-weight: 900; }
	:global(.modal) > :global(.fermer) { position: absolute; right: 14px; top: 14px; box-shadow: none; background: var(--field); }
	.rond { width: 56px; height: 56px; border-radius: 50%; background: var(--accent); color: var(--on-accent); margin: 0 auto var(--sp-4); display: flex; align-items: center; justify-content: center; }
	h2 { font-size: var(--fs-xl); font-weight: 900; }
	.resume { font-size: var(--fs-md); color: var(--muted); font-weight: 700; margin-top: var(--sp-2); }
	.lien { font-family: ui-monospace, Menlo, monospace; font-size: var(--fs-sm); background: var(--accent-soft); border-radius: var(--r-sm); padding: 8px 10px; word-break: break-all; margin: var(--sp-4) 0; user-select: all; }
	.boutons { display: flex; flex-direction: column; gap: var(--sp-3); }
</style>
