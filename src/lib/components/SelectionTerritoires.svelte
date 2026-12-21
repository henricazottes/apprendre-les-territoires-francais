<script lang="ts">
	/** Choix libre des territoires : mode custom (2e, 2f) et quizz (7, 7b). */
	import type { Snippet } from 'svelte';
	import { CODES, HEXAGONE, OUTRE_MER, REGIONS, cleDeTri, region, territoire, unionBBox } from '#lib/data/index.ts';
	import ChoiceRow from './ChoiceRow.svelte';
	import IconButton from './IconButton.svelte';
	import MapView from './MapView.svelte';
	import Modal from './Modal.svelte';
	import TerritoryTile from './TerritoryTile.svelte';

	let { selection, onchange, pied }: { selection: string[]; onchange: (codes: string[]) => void; pied: Snippet } = $props();

	/*
	 * Chaque toucher est retenu aussitôt, mais `selection` ne revient qu'une fois le choix enregistré :
	 * entre-temps, c'est le dernier choix fait ici qui fait foi, pour que deux touchers rapprochés
	 * ne s'écrasent pas.
	 */
	let enAttente = $state<string[] | null>(null);
	const actuelle = $derived(enAttente ?? selection);
	function changer(codes: string[]) {
		enAttente = codes;
		onchange(codes);
	}
	$effect(() => {
		if (enAttente && selection.length === enAttente.length && selection.every((c, i) => c === enAttente![i])) enAttente = null;
	});

	const choisis = $derived(new Set(actuelle));
	const trier = (codes: Iterable<string>) => [...new Set(codes)].sort((a, b) => cleDeTri(a) - cleDeTri(b));
	const toutHexagone = $derived(HEXAGONE.every((c) => choisis.has(c)));
	const toutOM = $derived(OUTRE_MER.every((c) => choisis.has(c)));

	function basculerGroupe(codes: string[], tout: boolean) {
		changer(tout ? actuelle.filter((c) => !codes.includes(c)) : trier([...actuelle, ...codes]));
	}
	function basculer(code: string) {
		changer(choisis.has(code) ? actuelle.filter((c) => c !== code) : trier([...actuelle, code]));
	}

	// Popup d'une région : ses départements à cocher. Chaque choix est retenu aussitôt, sans validation.
	let ouverte = $state<string | null>(null);
	function ouvrir(code: string) {
		ouverte = territoire(code).region;
	}
	const regionOuverte = $derived(ouverte ? region(ouverte) : null);
	const liste = $derived(regionOuverte ? trier(regionOuverte.territoires) : []);
	const touteLaRegion = $derived(liste.every((c) => choisis.has(c)));

	// Résumé : une pastille par région entamée, une par territoire d'outre-mer
	const pastilles = $derived([
		...REGIONS.filter((r) => r.code !== 'OM')
			.map((r) => ({ r, n: r.territoires.filter((c) => choisis.has(c)).length }))
			.filter((x) => x.n > 0)
			.map((x) => ({ cle: x.r.code, texte: `${x.r.nom} ${x.n}/${x.r.territoires.length}`, codes: x.r.territoires })),
		...OUTRE_MER.filter((c) => choisis.has(c)).map((c) => ({ cle: c, texte: `${c} ${territoire(c).nom}`, codes: [c] }))
	]);
	const couleur = (code: string) => (choisis.has(code) ? 'var(--accent)' : 'var(--neutral)');
</script>

<div class="raccourcis">
	<button type="button" class={['chip', { actif: toutHexagone && toutOM }]} aria-pressed={toutHexagone && toutOM} onclick={() => basculerGroupe(CODES, toutHexagone && toutOM)}>Tous</button>
	<button type="button" class={['chip', { actif: toutHexagone }]} aria-pressed={toutHexagone} onclick={() => basculerGroupe(HEXAGONE, toutHexagone)}>Hexagone</button>
	<button type="button" class={['chip', { actif: toutOM }]} aria-pressed={toutOM} onclick={() => basculerGroupe(OUTRE_MER, toutOM)}>Outre-mer</button>
</div>

<div class="section-label titre">Hexagone</div>
<div class="carte">
	<MapView {couleur} contoursRegions cliquables="tous" nommer label="Carte de l'Hexagone : touchez une région pour choisir ses départements" onchoix={ouvrir} marge={0.03} />
</div>

<div class="outre-mer">
	<div class="section-label">Outre-mer</div>
	<div class="tuiles">
		{#each OUTRE_MER as code (code)}
			<TerritoryTile {code} bandeau={choisis.has(code) ? 'accent' : 'ocean'} couleur={() => (choisis.has(code) ? 'var(--accent)' : 'var(--ocean)')} attenue={!choisis.has(code)} presse={choisis.has(code)} onclick={() => basculer(code)} />
		{/each}
	</div>
</div>

<section class="sheet" aria-label="Sélection">
	<div class="total">
		<div class="nombre">{actuelle.length}</div>
		<h2>{actuelle.length > 1 ? 'départements sélectionnés' : 'département sélectionné'}</h2>
	</div>
	{#if pastilles.length}
		<div class="pastilles">
			{#each pastilles as p (p.cle)}
				<button type="button" onclick={() => basculerGroupe(p.codes, true)} aria-label="Retirer {p.texte}">{p.texte} ✕</button>
			{/each}
		</div>
	{/if}
	{@render pied()}
</section>

{#if regionOuverte}
	<Modal label={regionOuverte.nom} onfermer={() => (ouverte = null)}>
		<!-- seule la liste défile : la carte de la région reste à l'écran -->
		<div class="region">
			<div class="tete"><h2>{regionOuverte.nom}</h2><IconButton icone="croix" taille="sm" label="Fermer" class="plat" onclick={() => (ouverte = null)} /></div>
			<div class="mini">
				<MapView codes={regionOuverte.territoires} cadre={unionBBox(regionOuverte.territoires)} {couleur} cliquables="tous" nommer label="Carte de la région {regionOuverte.nom}" onchoix={basculer} />
			</div>
			<div class="cases">
				{#each liste as code (code)}
					<ChoiceRow coche={choisis.has(code)} onchange={() => basculer(code)}>
						<span class="num">{code}</span><span class="nom">{territoire(code).nom}</span>
					</ChoiceRow>
				{/each}
			</div>
			<button type="button" class="chip tout" onclick={() => basculerGroupe(liste, touteLaRegion)}>{touteLaRegion ? 'Tout désélectionner' : 'Tout sélectionner'}</button>
		</div>
	</Modal>
{/if}

<style>
	.raccourcis { padding: 0 var(--page-x) 10px; display: flex; gap: var(--sp-2); }
	.chip { font-family: inherit; }
	.chip.actif { background: var(--accent); color: var(--on-accent); }
	.titre { padding: 0 var(--page-x) 6px; }
	.carte { margin: 0 var(--page-x); height: 330px; background: var(--surface); border-radius: var(--r-lg); overflow: hidden; }
	.outre-mer { padding: 12px var(--page-x) 16px; display: flex; flex-direction: column; gap: var(--sp-2); }
	.tuiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); }
	.sheet { position: sticky; bottom: 0; margin-top: auto; padding: 14px var(--page-x) calc(22px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: var(--sp-2); }
	.total { text-align: center; }
	.nombre { font-size: var(--fs-hero); font-weight: 900; line-height: 1; color: var(--accent-text); }
	.total h2 { margin-top: 2px; font-size: var(--fs-md); font-weight: 800; color: var(--muted); }
	.pastilles { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--sp-2); max-height: 76px; overflow-y: auto; }
	.pastilles button { border: 0; padding: 5px 10px; border-radius: var(--r-pill); background: var(--accent-tint); font-size: var(--fs-sm); font-weight: 800; color: var(--ink); }
	.tete { display: flex; align-items: center; gap: var(--sp-2); }
	.tete h2 { flex: 1; font-size: var(--fs-xl); font-weight: 900; }
	.tete :global(.plat) { box-shadow: none; background: var(--field); }
	/* hauteur de la fenêtre, moins les marges autour du popup et ses marges intérieures */
	.region { display: flex; flex-direction: column; max-height: calc(100dvh - 48px - var(--sp-6) - var(--sp-4)); }
	.mini { flex: none; height: 210px; margin: var(--sp-3) 0; border-radius: var(--r-md); background: var(--field); overflow: hidden; }
	.cases { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-2); }
	.cases :global(.choice-row) { flex: none; }
	.chip.tout { flex: none; align-self: center; margin-top: var(--sp-3); background: var(--field); box-shadow: none; }
	.num { width: 30px; font-weight: 900; }
	.nom { flex: 1; }
</style>
