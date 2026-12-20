<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/components/Button.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import TerritoryTile from '#lib/components/TerritoryTile.svelte';
	import { HEXAGONE, OUTRE_MER, PETITE_COURONNE, couleurRegion, unionBBox } from '#lib/data/index.ts';
	import { etat } from '#lib/etat.svelte.ts';

	const initiale = $derived((etat.profil.prenom.trim()[0] ?? '?').toUpperCase());
	const ouvrir = (code: string) => goto(`/explorer?t=${code}`);
</script>

<div class="screen is-fixe">
	<header>
		<h1>Apprendre les Territoires Français</h1>
		<a class="avatar" href="/profil" aria-label="Profil">{initiale}</a>
	</header>

	<div class="section-label titre">Hexagone</div>
	<div class="carte">
		<MapView couleur={couleurRegion} contoursRegions etiquettes="numeros" cliquables="tous" nommer label="Carte de France des départements avec leurs numéros" onchoix={ouvrir} marge={0.03} />
		<a class="encart" href="/explorer?t=75" aria-label="Explorer Paris et la petite couronne">
			<span class="mini">
				<MapView codes={HEXAGONE} cadre={unionBBox(PETITE_COURONNE)} marge={0.04} couleur={(c) => (PETITE_COURONNE.includes(c) ? couleurRegion(c) : 'var(--bg)')} etiquettes="numeros" etiquetesPour={PETITE_COURONNE} label="Encart Paris et petite couronne" />
			</span>
			<span class="legende">Paris</span>
		</a>
	</div>

	<div class="outre-mer">
		<div class="section-label">Outre-mer</div>
		<div class="tuiles">
			{#each OUTRE_MER as code (code)}
				<TerritoryTile {code} ombre href="/explorer?t={code}" />
			{/each}
		</div>
	</div>

	<div class="modes">
		<Button variante="training" href="/entrainement"><Icon nom="entrainement" taille={22} />Entraînement</Button>
		<Button variante="quizz" href="/quizz"><Icon nom="quizz" taille={20} />Quizz</Button>
	</div>
</div>

<style>
	header { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: 14px var(--page-x) 8px; }
	h1 { font-size: var(--fs-xl); font-weight: 900; line-height: 1.2; }
	.avatar { width: 44px; height: 44px; flex: none; border-radius: 50%; background: var(--yellow); box-shadow: var(--shadow-btn-accent); display: flex; align-items: center; justify-content: center; text-decoration: none; font-weight: 900; font-size: var(--fs-md); }
	.titre { padding: 4px var(--page-x) 6px; }
	.carte { position: relative; margin: 0 var(--page-x); flex: 1 1 330px; min-height: 240px; max-height: 420px; background: var(--surface); border-radius: var(--r-lg); box-shadow: var(--shadow-btn); overflow: hidden; }
	.encart { position: absolute; left: 10px; bottom: 10px; width: 66px; background: var(--bg); box-shadow: var(--shadow-btn); border-radius: var(--r-sm); overflow: hidden; text-decoration: none; }
	.mini { display: block; height: 56px; pointer-events: none; }
	.legende { display: block; font-size: var(--fs-xs); font-weight: 800; text-align: center; padding-bottom: 3px; }
	.outre-mer { padding: 10px var(--page-x) 0; display: flex; flex-direction: column; gap: var(--sp-2); }
	.tuiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); }
	.modes { margin-top: auto; padding: 8px var(--page-x) 14px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); }
</style>
