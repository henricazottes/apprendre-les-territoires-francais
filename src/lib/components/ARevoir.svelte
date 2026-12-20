<script lang="ts">
	/** Bloc « À revoir » de la fin de quizz (9, 9c). */
	import type { SessionTerminee } from '#lib/domain/types.ts';
	import { aRevoir } from '#lib/resume.ts';

	let { erreurs }: { erreurs: NonNullable<SessionTerminee['quizz']>['erreurs'] } = $props();
	const lignes = $derived(erreurs.map(aRevoir));
</script>

<section class="card">
	<h2 class="card-title">À revoir</h2>
	<div class="lignes">
		{#each lignes as l, i (i)}
			<div class="ligne">
				<span class="etiquette">{l.etiquette}</span>
				<span>
					{l.depart}&nbsp;:
					{#if l.dit}vous avez dit <s>{l.dit}</s>, c'est{/if}
					<strong>{l.bon}</strong>{#if l.precision}&nbsp;({l.precision}){/if}{#if l.pasLe}, pas le {l.pasLe}{/if}
				</span>
			</div>
		{/each}
	</div>
</section>

<style>
	.card-title { margin-bottom: 10px; }
	.lignes { display: flex; flex-direction: column; gap: var(--sp-2); font-size: var(--fs-md); }
	.ligne { display: flex; gap: var(--sp-2); align-items: center; }
	.etiquette { font-size: var(--fs-sm); font-weight: 900; background: var(--ko-soft); color: var(--ko-ink); border-radius: var(--r-xs); padding: 3px 8px; flex: none; }
</style>
