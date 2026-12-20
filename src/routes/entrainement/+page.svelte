<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import ChoiceRow from '#lib/components/ChoiceRow.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import SelectionTerritoires from '#lib/components/SelectionTerritoires.svelte';
	import TerritoryTile from '#lib/components/TerritoryTile.svelte';
	import { OUTRE_MER, REGIONS, region } from '#lib/data/index.ts';
	import { abandonner, choisirRegion, demarrerEntrainement, etatEntrainement, regionsProposees, type EtatHistoire } from '#lib/db/partie.ts';
	import { rangQuestion, totalPoints } from '#lib/domain/session.ts';
	import { etat, majReglages, toast } from '#lib/etat.svelte.ts';

	const custom = $derived(page.url.searchParams.get('mode') === 'custom');
	let histoire = $state<EtatHistoire | null>(null);
	let info = $state(false);
	let choix = $state<string | null>(null);
	let occupe = $state(false);

	async function rafraichir() {
		histoire = await etatEntrainement();
	}
	onMount(rafraichir);

	const debloques = $derived(new Set(histoire?.profil.debloques ?? []));
	const premiere = $derived(!!histoire && !histoire.profil.regionEnCours);
	const propositions = $derived(histoire ? regionsProposees(histoire.profil, histoire.caracs) : []);
	const suite = $derived(!!histoire && histoire.regionComplete && propositions.length > 0);
	const selection = $derived(etat.reglages.selectionCustom);
	const lot = $derived(etat.reglages.entrainement.tailleLot);

	// Présélection : la première voisine pour la suite, rien au premier lancement
	$effect(() => {
		if (suite && choix === null) choix = propositions[0].region.code;
	});

	const pastilles = $derived(
		REGIONS.map((r) => ({ r, n: r.territoires.filter((c) => debloques.has(c)).length }))
			.filter((x) => x.n > 0)
			.map((x) => ({ code: x.r.code, texte: `${x.r.nom} ${x.n}/${x.r.territoires.length}`, enCours: x.r.code === histoire?.profil.regionEnCours && x.n < x.r.territoires.length }))
	);
	const reprise = $derived(histoire?.enCours ? `question ${rangQuestion(histoire.enCours.ecrans, histoire.enCours.position)}/${totalPoints(histoire.enCours.ecrans)}` : null);

	async function lancer(sousMode: 'histoire' | 'custom' | 'oublies') {
		if (occupe) return;
		occupe = true;
		try {
			await abandonner('entrainement');
			const session = await demarrerEntrainement(sousMode);
			if (session) await goto('/entrainement/session');
			else {
				toast(sousMode === 'oublies' ? 'Rien à réviser pour le moment' : 'Aucune question à poser avec ces paramètres');
				await rafraichir();
			}
		} finally {
			occupe = false;
		}
	}

	async function validerRegion(demarrer: boolean) {
		if (!choix || occupe) return;
		await choisirRegion(choix);
		choix = null;
		if (demarrer) await lancer('histoire');
		else await rafraichir();
	}
</script>

{#snippet listeRegions(items: { code: string; nom: string; nb: number; voisine: boolean }[])}
	<div class="regions" role="radiogroup" aria-label="Régions">
		{#each items as r (r.code)}
			<ChoiceRow type="radio" coche={choix === r.code} onchange={() => (choix = r.code)}>
				<span class="nom-region">{r.nom}{#if r.voisine} <span class="voisine">voisine</span>{/if}</span>
				<span class="nb">{r.nb} dép.</span>
			</ChoiceRow>
		{/each}
	</div>
{/snippet}

{#snippet boutons(sousMode: 'histoire' | 'custom', bloque: boolean)}
	{#if reprise}
		<div class="duo">
			<Button variante="secondary" disabled={bloque || occupe} onclick={() => lancer(sousMode)}>Nouvelle partie</Button>
			<Button class="reprendre" href="/entrainement/session"><span class="gros">Reprendre</span><span class="fin">{reprise}</span></Button>
		</div>
	{:else}
		<Button disabled={bloque || occupe} onclick={() => lancer(sousMode)}>Démarrer</Button>
	{/if}
{/snippet}

<div class="screen">
	<header>
		<IconButton icone="croix" label="Fermer" href="/" />
		<h1>Entraînement <button type="button" class="aide" aria-label="Comment fonctionnent les modes d'entraînement" onclick={() => (info = true)}>i</button></h1>
		<IconButton icone="reglages" label="Paramètres du mode en cours" href="/entrainement/parametres{custom ? '?mode=custom' : ''}" />
	</header>
	<nav aria-label="Mode d'entraînement">
		<a href="/entrainement" class={{ actif: !custom }} aria-current={!custom ? 'page' : undefined} data-sveltekit-replacestate>Mode histoire</a>
		<a href="/entrainement?mode=custom" class={{ actif: custom }} aria-current={custom ? 'page' : undefined} data-sveltekit-replacestate>Mode custom</a>
	</nav>

	{#if custom}
		<SelectionTerritoires {selection} onchange={(codes) => majReglages({ selectionCustom: codes })}>
			{#snippet pied()}
				{#if selection.length}
					<div class="note">{selection.filter((c) => debloques.has(c)).length} débloqués · les autres arrivent par lots de {lot}</div>
				{/if}
				{@render boutons('custom', selection.length === 0)}
			{/snippet}
		</SelectionTerritoires>
	{:else if histoire}
		<div class="legende">
			<span class="section-label">Hexagone</span>
			<span class="cle debut"><i class="accent"></i>Débloqués</span>
			<span class="cle"><i class="neutre"></i>À venir</span>
		</div>
		<div class="carte">
			<MapView couleur={(c) => (debloques.has(c) ? 'var(--accent)' : 'var(--neutral)')} contoursRegions label="Carte des départements débloqués" marge={0.03} />
		</div>
		<div class="outre-mer">
			<span class="section-label">Outre-mer</span>
			<div class="tuiles">
				{#each OUTRE_MER as code (code)}
					<TerritoryTile {code} bandeau={debloques.has(code) ? 'accent' : 'ocean'} couleur={() => (debloques.has(code) ? 'var(--accent)' : 'var(--ocean)')} attenue={!debloques.has(code)} />
				{/each}
			</div>
		</div>

		<section class="sheet" aria-label="Progression">
			<div class="total">
				<div class="nombre">{debloques.size}</div>
				<h2>{debloques.size > 1 ? 'départements débloqués' : 'département débloqué'}</h2>
			</div>
			{#if pastilles.length}
				<div class="pastilles">
					{#each pastilles as p (p.code)}<span class={{ 'en-cours': p.enCours }}>{p.texte}{p.enCours ? ' · en cours' : ''}</span>{/each}
				</div>
			{/if}
			{#if histoire.regionComplete && !propositions.length}
				<div class="note">Toutes les régions sont complètes. Bravo !</div>
			{/if}
			{#if histoire.nbOubliees > 0}
				<Button variante="secondary" disabled={occupe} onclick={() => lancer('oublies')}><span class="rose"><Icon nom="reprise" taille={18} /></span>Réviser mes oubliés <span class="compte">{histoire.nbOubliees}</span></Button>
			{/if}
			{@render boutons('histoire', premiere)}
		</section>
	{/if}
</div>

{#if info}
	<Modal label="Les modes d'entraînement" onfermer={() => (info = false)}>
		<div class="tete"><h2>Les modes d'entraînement</h2><IconButton icone="croix" taille="sm" label="Fermer" class="plat" onclick={() => (info = false)} /></div>
		<div class="explications">
			<h3 class="histoire">Mode histoire</h3>
			<div><span class="puce un">1</span><span>Vous choisissez une région de départ.</span></div>
			<div><span class="puce deux">2</span><span>Les départements arrivent par {lot}. Dès que les précédents sont bien connus, les suivants sont débloqués.</span></div>
			<div><span class="puce trois">3</span><span>Une région complète ? Vous choisissez la suivante.</span></div>
			<h3 class="custom">Mode custom</h3>
			<div><span class="puce info">✓</span><span>Vous choisissez librement vos régions et territoires.</span></div>
			<div><span class="puce info">★</span><span>Vos réponses comptent dans votre apprentissage, et les départements débloqués ici rejoignent votre histoire.</span></div>
		</div>
		<Button variante="dark" onclick={() => (info = false)}>Compris</Button>
	</Modal>
{:else if !custom && premiere}
	<Modal label="Par quelle région commencer ?" onfermer={() => goto('/')}>
		<h2 class="titre-popup">Par quelle région commencer ?</h2>
		{@render listeRegions(REGIONS.map((r) => ({ code: r.code, nom: r.nom, nb: r.territoires.length, voisine: false })))}
		<Button disabled={!choix || occupe} onclick={() => validerRegion(true)}>Commencer</Button>
	</Modal>
{:else if !custom && suite && histoire}
	<Modal label="Région suivante">
		<div class="titre-popup">
			<div class="etoile" aria-hidden="true">★</div>
			<h2>{region(histoire.profil.regionEnCours!).nom} complète&nbsp;!</h2>
			<div class="sous">Quelle région apprendre ensuite ?</div>
		</div>
		{@render listeRegions(propositions.map((p) => ({ code: p.region.code, nom: p.region.nom, nb: p.region.territoires.length, voisine: p.voisine })))}
		<Button disabled={!choix || occupe} onclick={() => validerRegion(false)}>Continuer</Button>
	</Modal>
{/if}

<style>
	header { display: flex; align-items: center; gap: var(--sp-2); padding: 14px var(--page-x) 8px; }
	h1 { flex: 1; font-size: var(--fs-xl); font-weight: 900; display: flex; align-items: center; gap: var(--sp-2); }
	.aide { width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 2px solid var(--muted); background: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-size: var(--fs-sm); font-weight: 900; color: var(--muted); position: relative; }
	.aide::after { content: ''; position: absolute; inset: -12px; }
	nav { margin: 0 var(--page-x) 12px; display: flex; gap: var(--sp-1); background: var(--line); border-radius: var(--r-md); padding: var(--sp-1); }
	nav a { flex: 1; height: 40px; border-radius: var(--r-sm); display: flex; align-items: center; justify-content: center; font-size: var(--fs-md); font-weight: 800; color: var(--muted); text-decoration: none; }
	nav a.actif { background: var(--surface); font-weight: 900; color: var(--ink); }

	.legende { padding: 0 var(--page-x) 6px; display: flex; align-items: center; gap: var(--sp-3); }
	.cle { display: flex; align-items: center; gap: var(--sp-1); font-size: var(--fs-xs); font-weight: 700; color: var(--muted); }
	.cle.debut { margin-left: auto; }
	.cle i { width: 10px; height: 10px; border-radius: var(--r-xs); }
	.cle i.accent { background: var(--accent); }
	.cle i.neutre { background: var(--neutral); }
	.carte { margin: 0 var(--page-x); height: 330px; background: var(--surface); border-radius: var(--r-lg); overflow: hidden; }
	.outre-mer { padding: 12px var(--page-x) 16px; display: flex; flex-direction: column; gap: var(--sp-2); }
	.tuiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); }

	.sheet { position: sticky; bottom: 0; margin-top: auto; padding: 14px var(--page-x) calc(22px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: var(--sp-2); }
	.total { text-align: center; }
	.nombre { font-size: var(--fs-hero); font-weight: 900; line-height: 1; color: var(--accent); }
	.total h2 { margin-top: 2px; font-size: var(--fs-md); font-weight: 800; color: var(--muted); }
	.pastilles { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--sp-2); font-size: var(--fs-sm); font-weight: 800; }
	.pastilles span { padding: 5px 10px; border-radius: var(--r-pill); background: var(--accent-tint); }
	.pastilles span.en-cours { background: var(--yellow-tint); }
	.note { font-size: var(--fs-sm); color: var(--muted); text-align: center; }
	.duo { display: flex; gap: var(--sp-2); }
	.duo :global(.btn) { flex: 1; }
	.duo :global(.reprendre) { flex: 1.3; flex-direction: column; gap: 0; line-height: 1.1; }
	.gros { font-size: var(--fs-lg); font-weight: 900; }
	.fin { font-size: var(--fs-sm); font-weight: 700; opacity: 0.9; }
	.rose { display: inline-flex; color: var(--accent-strong); }
	.compte { background: var(--st-forgot); border-radius: var(--r-pill); padding: 1px 8px; font-size: var(--fs-sm); font-weight: 900; }

	.tete { display: flex; align-items: center; gap: var(--sp-2); }
	.tete h2 { flex: 1; font-size: var(--fs-xl); font-weight: 900; }
	.tete :global(.plat) { box-shadow: none; background: var(--field); }
	.explications { display: flex; flex-direction: column; gap: var(--sp-2); font-size: var(--fs-md); line-height: 1.4; margin: var(--sp-3) 0; }
	.explications div { display: flex; gap: var(--sp-2); }
	.explications h3 { font-size: var(--fs-md); font-weight: 900; }
	h3.histoire { color: var(--accent); }
	h3.custom { color: var(--info-strong); margin-top: 6px; }
	.puce { width: 26px; height: 26px; flex: none; border-radius: 50%; font-weight: 900; font-size: var(--fs-sm); display: flex; align-items: center; justify-content: center; }
	.puce.un { background: var(--accent); color: var(--white); }
	.puce.deux { background: var(--yellow); }
	.puce.trois { background: var(--ok); }
	.puce.info { background: var(--info); }

	.titre-popup { text-align: center; }
	h2.titre-popup, .titre-popup h2 { font-size: var(--fs-xl); font-weight: 900; }
	.etoile { font-size: var(--fs-hero); line-height: 1; color: var(--yellow); }
	.sous { font-size: var(--fs-md); color: var(--muted); margin-top: 2px; }
	.regions { display: flex; flex-direction: column; gap: var(--sp-2); margin: var(--sp-3) 0; }
	.nom-region { flex: 1; }
	.voisine { font-size: var(--fs-xs); font-weight: 900; color: var(--ok-ink); background: var(--ok-soft); border-radius: var(--r-xs); padding: 1px 6px; }
	.nb { font-size: var(--fs-sm); color: var(--muted); }
</style>
