<script lang="ts">
	/** Paramètres d'une partie (3, 7c) : indice, réponses attendues, mode, nombre de questions. */
	import type { Indice, Parametres, ParametresEntrainement, TypeCarac } from '#lib/domain/types.ts';
	import { ORDRE_TYPES } from '#lib/domain/questions.ts';
	import ChoiceRow from './ChoiceRow.svelte';
	import IconButton from './IconButton.svelte';
	import Segmented from './Segmented.svelte';

	let { valeur, avance = false, onchange }: { valeur: Parametres | ParametresEntrainement; avance?: boolean; onchange: (p: Partial<ParametresEntrainement>) => void } = $props();

	const NOMS: Record<TypeCarac, string> = { numero: 'Numéro', nom: 'Nom', chefLieu: 'Préfecture', lieu: 'Lieu' };
	const PAS = 5;

	function indice(i: Indice) {
		// l'indice ne peut pas être aussi une réponse attendue
		onchange({ indice: i, reponses: valeur.reponses.filter((r) => r !== i) });
	}
	function reponse(t: TypeCarac) {
		const reponses = valeur.reponses.includes(t) ? valeur.reponses.filter((r) => r !== t) : ORDRE_TYPES.filter((r) => r === t || valeur.reponses.includes(r));
		// décocher la dernière revient à « toutes les autres »
		onchange({ reponses, toutesLesAutres: reponses.length === 0 });
	}
	const lot = $derived('tailleLot' in valeur ? valeur.tailleLot : 5);
	const seuil = $derived('seuil' in valeur ? Math.round(valeur.seuil * 100) : 80);
</script>

<section class="card">
	<h2 class="card-title">Indice de départ</h2>
	<div class="grille" role="radiogroup" aria-label="Indice de départ">
		{#each ORDRE_TYPES as t (t)}
			<ChoiceRow type="radio" coche={valeur.indice === t} onchange={() => indice(t)}>{NOMS[t]}</ChoiceRow>
		{/each}
		<ChoiceRow type="radio" large coche={valeur.indice === 'aleatoire'} onchange={() => indice('aleatoire')}>Aléatoire</ChoiceRow>
	</div>
</section>

<section class="card">
	<h2 class="card-title">Réponses attendues</h2>
	<div class="grille">
		{#each ORDRE_TYPES as t (t)}
			<ChoiceRow coche={!valeur.toutesLesAutres && valeur.reponses.includes(t)} desactive={valeur.indice === t} onchange={() => reponse(t)}>{NOMS[t]}</ChoiceRow>
		{/each}
		<ChoiceRow large coche={valeur.toutesLesAutres} onchange={() => onchange({ toutesLesAutres: true, reponses: [] })}>Toutes les autres</ChoiceRow>
	</div>
</section>

<section class="card">
	<h2 class="card-title">Mode de réponse</h2>
	<Segmented label="Mode de réponse" valeur={valeur.mode} onchange={(mode) => onchange({ mode })} options={[{ valeur: 'auto', libelle: 'Auto' }, { valeur: 'qcm', libelle: 'QCM' }, { valeur: 'saisie', libelle: 'Saisie libre' }]} />
</section>

<section class="card ligne">
	<h2 class="card-title sans-marge">Questions par session <span class="hint">(max.)</span></h2>
	<div class="pas">
		<IconButton taille="sm" label="Moins" disabled={valeur.nbQuestions <= PAS} onclick={() => onchange({ nbQuestions: valeur.nbQuestions - PAS })}>−</IconButton>
		<span class="nombre">{valeur.nbQuestions}</span>
		<IconButton taille="sm" label="Plus" disabled={valeur.nbQuestions >= 100} onclick={() => onchange({ nbQuestions: valeur.nbQuestions + PAS })}>+</IconButton>
	</div>
</section>

{#if avance}
	<section class="card">
		<h2 class="card-title">Réglages avancés</h2>
		<div class="avances">
			<div class="rang">
				<span>Nouveaux départements par lot</span>
				<div class="pas">
					<IconButton taille="xs" label="Moins de départements par lot" disabled={lot <= 1} onclick={() => onchange({ tailleLot: lot - 1 })}>−</IconButton>
					<span class="nombre">{lot}</span>
					<IconButton taille="xs" label="Plus de départements par lot" disabled={lot >= 10} onclick={() => onchange({ tailleLot: lot + 1 })}>+</IconButton>
				</div>
			</div>
			<div>
				<div class="rang"><label for="seuil">Déblocage du lot suivant</label><span class="fort">{seuil} % acquises</span></div>
				<input id="seuil" type="range" min="50" max="100" step="5" value={seuil} style:--part="{((seuil - 50) / 50) * 100}%" oninput={(e) => onchange({ seuil: Number(e.currentTarget.value) / 100 })} />
			</div>
		</div>
	</section>
{/if}

<style>
	.card-title { margin-bottom: var(--sp-3); }
	.card-title.sans-marge { margin-bottom: 0; }
	.grille { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
	.ligne { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); }
	.pas { display: flex; align-items: center; gap: var(--sp-3); }
	.nombre { font-size: var(--fs-lg); font-weight: 900; min-width: 26px; text-align: center; }
	.avances { display: flex; flex-direction: column; gap: var(--sp-3); font-size: var(--fs-md); font-weight: 700; }
	.rang { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); }
	.fort { font-weight: 900; }
	input[type='range'] { -webkit-appearance: none; appearance: none; width: 100%; height: 32px; margin: 0; background: transparent; }
	input[type='range']::-webkit-slider-runnable-track { height: 8px; border-radius: var(--r-pill); background: linear-gradient(to right, var(--accent) var(--part), var(--neutral) var(--part)); }
	input[type='range']::-moz-range-track { height: 8px; border-radius: var(--r-pill); background: linear-gradient(to right, var(--accent) var(--part), var(--neutral) var(--part)); }
	input[type='range']::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -6px; border-radius: 50%; background: var(--surface); border: 3px solid var(--accent); box-sizing: border-box; }
	input[type='range']::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: var(--surface); border: 3px solid var(--accent); box-sizing: border-box; }
</style>
