<script lang="ts">
	import type { Statut, TypeCarac } from '#lib/domain/types.ts';

	/** Pastille « i » du statut de la caractéristique demandée, avec sa bulle d'explication (4c bis). */
	let { statut, type, libelle }: { statut: Statut; type: TypeCarac; libelle: string } = $props();
	let ouvert = $state(false);

	const CLASSES = { appris: 'is-learned', enCours: 'is-progress', oublie: 'is-forgot' } as const;
	const NOMS = { appris: 'Appris', enCours: 'En cours', oublie: 'Oublié' } as const;
	const objet = $derived(type === 'numero' ? 'ce numéro' : type === 'nom' ? 'ce nom' : type === 'lieu' ? 'ce lieu' : `cette ${libelle.toLowerCase() === 'chef-lieu' ? 'réponse' : 'préfecture'}`);
	const feminin = $derived(objet.startsWith('cette'));
	const explication = $derived(
		statut === 'oublie'
			? `Vous vous êtes trompé sur ${objet} lors d'une révision. ${feminin ? 'Elle' : 'Il'} revient plus souvent jusqu'à ce que vous ${feminin ? 'la' : 'le'} retrouviez deux fois.`
			: statut === 'appris'
				? `Vous connaissez ${objet}. ${feminin ? 'Elle' : 'Il'} revient de temps en temps, à intervalles de plus en plus longs.`
				: `Vous apprenez ${objet} : trois bonnes réponses d'affilée et ${feminin ? 'elle' : 'il'} sera ${feminin ? 'apprise' : 'appris'}.`
	);
	const RAPPELS = { appris: 'Appris : révision espacée', enCours: 'En cours : pas encore appris', oublie: 'Oublié : revient plus souvent' } as const;
	const autres = $derived((['appris', 'enCours', 'oublie'] as const).filter((s) => s !== statut));
</script>

<button type="button" class="status-info {CLASSES[statut]}" aria-label="Statut : {NOMS[statut].toLowerCase()}. Afficher l'explication" aria-expanded={ouvert} onclick={() => (ouvert = !ouvert)}>i</button>
{#if ouvert}
	<button type="button" class="voile" aria-label="Fermer l'explication" onclick={() => (ouvert = false)}></button>
	<div class="status-popover" role="dialog" aria-label="Statut de cette question">
		<span class="fleche" aria-hidden="true"></span>
		<div class="titre"><span class="status-dot {CLASSES[statut]}"></span>{NOMS[statut]}</div>
		<p>{explication}</p>
		<div class="rappels">
			{#each autres as s (s)}
				<div><span class="status-dot {CLASSES[s]}"></span>{RAPPELS[s]}</div>
			{/each}
		</div>
	</div>
{/if}

<style>
	.voile { position: fixed; inset: 0; z-index: 4; border: 0; background: transparent; }
	.status-popover { right: 0; top: 44px; animation: apparition 0.15s ease-out; }
	.fleche { position: absolute; right: 16px; top: -6px; width: 12px; height: 12px; background: var(--surface); transform: rotate(45deg); }
	.titre { display: flex; align-items: center; gap: var(--sp-2); font-size: var(--fs-md); font-weight: 900; }
	p { margin-top: 6px; font-size: var(--fs-sm); font-weight: 700; color: var(--muted); line-height: 1.4; }
	.rappels { border-top: 1px solid var(--line); margin-top: 10px; padding-top: var(--sp-2); display: flex; flex-direction: column; gap: var(--sp-1); font-size: var(--fs-xs); font-weight: 700; color: var(--muted); }
	.rappels div { display: flex; align-items: center; gap: var(--sp-2); }
</style>
