<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import Header from '#lib/components/Header.svelte';
	import Parametres from '#lib/components/Parametres.svelte';
	import { abandonner, demarrerEntrainement } from '#lib/db/partie.ts';
	import { parametresValides } from '#lib/domain/questions.ts';
	import { etat, majReglages, toast } from '#lib/etat.svelte.ts';

	const custom = $derived(page.url.searchParams.get('mode') === 'custom');
	const retour = $derived(`/entrainement${custom ? '?mode=custom' : ''}`);
	const p = $derived(etat.reglages.entrainement);
	let occupe = $state(false);

	async function demarrer() {
		if (occupe) return;
		occupe = true;
		try {
			await abandonner('entrainement');
			const session = await demarrerEntrainement(custom ? 'custom' : 'histoire');
			if (session) await goto('/entrainement/session');
			else {
				// pas encore de région ou de sélection : le choix se fait sur l'écran du mode
				if (etat.profil.regionEnCours || custom) toast('Aucune question à poser avec ces paramètres');
				await goto(retour);
			}
		} finally {
			occupe = false;
		}
	}
</script>

<div class="screen">
	<Header titre="Paramètres" href={retour} />
	<div class="contenu">
		<Parametres valeur={p} avance onchange={(patch) => majReglages({ entrainement: { ...p, ...patch } })} />
		<Button class="bas" disabled={!parametresValides(p) || occupe} onclick={demarrer}>Démarrer</Button>
	</div>
</div>

<style>
	.contenu { flex: 1; display: flex; flex-direction: column; gap: var(--sp-3); padding: 0 var(--page-x) var(--sp-6); }
	.contenu :global(.bas) { margin-top: auto; }
</style>
