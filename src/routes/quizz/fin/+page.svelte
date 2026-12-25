<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import ARevoir from '#lib/components/ARevoir.svelte';
	import Button from '#lib/components/Button.svelte';
	import Decor from '#lib/components/Decor.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import ScoreRing from '#lib/components/ScoreRing.svelte';
	import { CODES, REGIONS_LIEN } from '#lib/data/index.ts';
	import { db } from '#lib/db/schema.ts';
	import { decoder, lienDePartage } from '#lib/domain/quiz.ts';
	import type { SessionTerminee } from '#lib/domain/types.ts';
	import { etat } from '#lib/etat.svelte.ts';
	import { estOrdinateur, partagerLien } from '#lib/partage.ts';
	import { dePrenom, departIndice, pluriel, resumeTerritoires } from '#lib/resume.ts';

	let s = $state<SessionTerminee | null>(null);
	onMount(async () => {
		const id = page.url.searchParams.get('s');
		const trouvee = id ? await db.sessions.get(id) : undefined;
		if (!trouvee?.quizz) await goto('/quizz', { replaceState: true });
		else s = trouvee;
	});

	const q = $derived(s?.quizz ? decoder(s.quizz.code, CODES, REGIONS_LIEN) : null);
	const part = $derived(s && s.total ? s.score / s.total : 0);
	const titre = $derived(part >= 0.8 ? 'Bravo !' : part >= 0.5 ? 'Bien joué !' : 'On continue !');
	const connu = $derived(etat.profil.onboardingTermine);

	function partager() {
		if (!s?.quizz) return;
		// le lien garde le prénom de qui a lancé le défi ; le score n'y figure jamais
		const prenom = s.quizz.invite ? s.quizz.de : etat.profil.prenom || null;
		void partagerLien(lienDePartage(location.origin, s.quizz.code, prenom), 'Quizz sur les territoires français', 'Je vous défie sur les territoires français !');
	}
</script>

{#if s?.quizz}
	<div class="screen fin">
		<Decor />
		<div class="haut">
			<IconButton class="fermer" icone="croix" label="Fermer et revenir à l'accueil" href="/" />
			<div class="anneau"><ScoreRing score={s.score} total={s.total} /></div>
			<h1>{titre}</h1>
			{#if s.quizz.invite}
				<div class="sous">{s.quizz.de ? `Vous avez relevé le défi ${dePrenom(s.quizz.de)}.` : 'Vous avez relevé le défi.'}</div>
			{/if}
		</div>
		<div class="cartes">
			{#if !s.quizz.invite && q}
				<section class="card recap">
					<strong>{resumeTerritoires(q.territoires, true)}</strong> · {departIndice(q.params.indice)} · {pluriel(s.total, 'question', 'questions')}
					<div class="tirage">tirage {s.quizz.code.slice(-6)}</div>
				</section>
			{/if}
			{#if s.quizz.erreurs.length}
				<ARevoir erreurs={s.quizz.erreurs} />
			{/if}
			<div class="boutons">
				<Button onclick={partager}><Icon nom="partage" taille={18} />{estOrdinateur() ? 'Copier le lien' : 'Partager ce quizz'}</Button>
				{#if connu}
					<Button variante="secondary" href="/quizz">Nouveau quizz</Button>
				{:else}
					<Button variante="secondary" href="/">Découvrir l'application</Button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.fin { position: relative; }
	.haut { position: relative; padding: 14px var(--page-x) 6px; text-align: center; }
	.haut :global(.fermer) { position: absolute; left: var(--page-x); top: 14px; }
	.anneau { margin: 52px auto 10px; }
	h1 { margin-top: var(--sp-1); font-size: var(--fs-xxl); font-weight: 900; }
	.sous { font-size: var(--fs-md); color: var(--muted); font-weight: 700; margin-top: 6px; }
	.cartes { position: relative; flex: 1; padding: 38px var(--page-x) 24px; display: flex; flex-direction: column; gap: var(--sp-4); }
	.recap { padding: 12px 14px; font-size: var(--fs-sm); line-height: 1.5; }
	.tirage { font-family: ui-monospace, Menlo, monospace; font-size: var(--fs-xs); color: var(--muted); }
	.boutons { margin-top: auto; display: flex; flex-direction: column; gap: 10px; }
</style>
