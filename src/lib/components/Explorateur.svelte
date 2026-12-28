<script lang="ts">
	/**
	 * L'accueil et l'Explorer : un seul écran, une seule carte.
	 * À l'accueil, la carte défile lentement autour du globe derrière le titre et les boutons.
	 * « Explorer » les retire et rend la carte ; le bouton d'accueil les ramène et relance le défilé.
	 *
	 * L'écran est gardé par la mise en page (+layout.svelte) : sur les autres pages il est masqué,
	 * pas détruit, et la carte réapparaît aussitôt au retour.
	 */
	import { tick } from 'svelte';
	import { pushState } from '$app/navigation';
	import { page } from '$app/state';
	import { apercu } from '#lib/apercu.ts';
	import { niveau } from '#lib/domain/levels.ts';
	import Couronne from './Couronne.svelte';
	import Button from '#lib/components/Button.svelte';
	import ChoiceRow from '#lib/components/ChoiceRow.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import MapGL from '#lib/components/MapGL.svelte';
	import TerritoryTile from '#lib/components/TerritoryTile.svelte';
	import { HEXAGONE, OUTRE_MER, PETITE_COURONNE, TERRITOIRES, couleurRegion, estOutreMer, existe, libelleType, region, territoire, unionBBox, type BBox } from '#lib/data/index.ts';
	import { lireCaracs } from '#lib/db/partie.ts';
	import { cle, rappel, type Caracs } from '#lib/domain/learning.ts';
	import { chercher } from '#lib/domain/search.ts';
	import type { TypeCarac } from '#lib/domain/types.ts';
	import { etat, majReglages } from '#lib/etat.svelte.ts';

	let {
		accueil = false,
		visible = true
	}: {
		/** Route d'accueil : la carte défile en fond tant qu'on n'a pas touché « Explorer » */
		accueil?: boolean;
		/** Faux sur les autres pages : l'écran reste en mémoire, masqué et à l'arrêt */
		visible?: boolean;
	} = $props();
	const enAccueil = $derived(accueil && !page.state.explorer);
	const initiale = $derived((etat.profil.prenom.trim()[0] ?? '?').toUpperCase());
	const couronne = $derived(niveau(etat.profil.apprisUneFois.length).complet || apercu(page.url, 'france-complete'));
	/** L'adresse devient /explorer sans changer de page : la carte reste en place, et « retour » ramène l'accueil. */
	const explorer = () => pushState('/explorer', { explorer: true });
	$effect(() => {
		if (!enAccueil) return;
		selection = null;
		tiroir = recherche = affichage = false;
	});

	// `?perf` affiche l'encadré de mesures de fluidité, `?dpr=2` fixe la densité de pixels du dessin
	const params = page.url.searchParams;
	const mesure = params.has('perf');
	const dpr = Number(params.get('dpr')) || undefined;
	let carte = $state<MapGL>();
	let auMin = $state(false);
	let auMax = $state(false);
	let selection = $state<string | null>(null);
	let affichage = $state(false);
	let tiroir = $state(false);
	let recherche = $state(false);
	let requete = $state('');
	let champ = $state<HTMLInputElement>();
	let caracs = $state<Caracs>(new Map());
	let fiche = $state<HTMLElement>();

	/** Zone autour d'un territoire : lui et un peu de ses voisins. */
	function autour(codes: string[], facteur = 1.6): BBox {
		const [x0, y0, x1, y1] = unionBBox(codes);
		const mx = ((x1 - x0) * (facteur - 1)) / 2, my = ((y1 - y0) * (facteur - 1)) / 2;
		return [x0 - mx, y0 - my, x1 + mx, y1 + my];
	}

	// Arrivée par un lien `?t=` : la carte s'ouvre centrée sur ce territoire
	const cadreDe = (code: string) => autour(code === '75' ? PETITE_COURONNE : [code], estOutreMer(code) ? 2.4 : 3);
	// svelte-ignore state_referenced_locally (premier affichage ; ensuite, voir l'effet plus bas)
	const depart = accueil ? null : params.get('t');
	const initial = depart && existe(depart) ? depart : null;
	const cadreInitial = initial ? cadreDe(initial) : unionBBox(HEXAGONE);

	// L'écran déjà en mémoire, on y revient par un autre lien `?t=` : la carte s'y place sans animation
	let dernierLien = depart;
	$effect(() => {
		if (!visible || accueil) {
			dernierLien = null;
			return;
		}
		const code = page.url.searchParams.get('t');
		if (code === dernierLien) return;
		dernierLien = code;
		if (!code || !existe(code)) return;
		selection = null;
		carte?.cadrer(cadreDe(code), false);
	});

	// La progression a pu changer pendant qu'on était ailleurs (entraînement) : relue à chaque retour
	$effect(() => {
		if (visible) void lireCaracs().then((c) => (caracs = c));
	});

	const calques = $derived(etat.reglages.explorer);
	const t = $derived(selection ? territoire(selection) : null);
	const resultats = $derived(chercher(requete, TERRITOIRES));

	async function ouvrir(code: string) {
		if (enAccueil) explorer(); // un territoire touché sur la carte de l'accueil
		selection = code;
		recherche = false;
		tiroir = false;
		affichage = false;
		await tick();
		carte?.cadrer(autour([code], estOutreMer(code) ? 1.5 : 1.8), true, fiche?.offsetHeight ?? 0);
	}
	function fermerFiche() {
		selection = null;
	}
	function aller(codes: string[]) {
		tiroir = false;
		selection = null;
		// depuis le tiroir, la carte s'élève puis redescend sur le territoire choisi
		carte?.voler(codes.length > 1 ? unionBBox(codes) : autour(codes, 1.7));
	}
	async function chercherTerritoire() {
		recherche = true;
		requete = '';
		affichage = false;
		await tick();
		champ?.focus();
	}

	// « Ma progression » : probabilité de rappel à 7 jours (FSRS), ou l'avancement avant « appris »
	const TYPES_FICHE: TypeCarac[] = ['numero', 'nom', 'chefLieu', 'lieu'];
	const progression = $derived.by(() => {
		if (!selection) return [];
		const maintenant = new Date();
		return TYPES_FICHE.flatMap((type) => {
			const c = caracs.get(cle(selection!, type));
			if (!c) return [];
			const r = rappel(c, maintenant, 7);
			const part = r !== null ? Math.round(r * 100) : Math.round((Math.min(c.serie, 3) / 3) * 100);
			return [{ type, part, texte: r !== null ? `${part} %` : 'en cours', couleur: c.statut === 'oublie' ? 'oublie' : c.statut === 'appris' && part >= 80 ? 'appris' : 'enCours' }];
		});
	});

	function morceaux(texte: string, plage: [number, number] | null) {
		return plage ? [texte.slice(0, plage[0]), texte.slice(plage[0], plage[1]), texte.slice(plage[1])] : [texte, '', ''];
	}
</script>

<div class={['explorer', { masque: !visible }]} inert={!visible}>
	<MapGL
		bind:this={carte}
		bind:auMin
		bind:auMax
		{mesure}
		{dpr}
		cadre={cadreInitial}
		marge={0.04}
		retrait={{ haut: 70, bas: 32 }}
		couleur={couleurRegion}
		{calques}
		surlignes={selection ? [{ code: selection, trait: 'var(--map-selected)' }] : []}
		label="Carte de France et du monde : touchez un territoire pour ouvrir sa fiche"
		onchoix={ouvrir}
		defile={visible && enAccueil}
		ongeste={explorer}
	/>

	{#if enAccueil}
		<div class="haut">
			<h1 class="app">Apprendre les Territoires Français</h1>
			<a class="avatar" href="/profil" aria-label="Profil">{#if couronne}<span class="couronne"><Couronne taille={26} reflet={{ diametre: 44, haut: -13 }} /></span>{/if}{initiale}</a>
		</div>
		<div class="modes">
			<Button variante="explorer" class="large" onclick={explorer}><Icon nom="planisphere" taille={22} />Explorer</Button>
			<Button variante="training" href="/entrainement"><Icon nom="entrainement" taille={22} />Entraînement</Button>
			<Button variante="quizz" href="/quizz"><Icon nom="quizz" taille={20} />Quizz</Button>
		</div>
	{:else}
	<header>
		{#if accueil}
			<IconButton icone="accueil" label="Retour à l'accueil" onclick={() => history.back()} />
		{:else}
			<IconButton icone="accueil" label="Retour à l'accueil" href="/" />
		{/if}
		<h1 class="visually-hidden">Explorer</h1>
		<span class="espace"></span>
		<IconButton icone="recherche" label="Rechercher un territoire" onclick={chercherTerritoire} />
		<IconButton icone="reglages" label="Paramètres d'affichage" aria-expanded={affichage} onclick={() => (affichage = !affichage)} />
	</header>

	{#if affichage}
		<button type="button" class="voile clair" aria-label="Fermer les paramètres d'affichage" onclick={() => (affichage = false)}></button>
		<div class="affichage" role="dialog" aria-label="Afficher sur la carte">
			<div class="section-label">Afficher sur la carte</div>
			<ChoiceRow coche={calques.numero} onchange={() => majReglages({ explorer: { ...calques, numero: !calques.numero } })}>Numéro</ChoiceRow>
			<ChoiceRow coche={calques.nom} onchange={() => majReglages({ explorer: { ...calques, nom: !calques.nom } })}>Nom</ChoiceRow>
			<ChoiceRow coche={calques.chefLieu} onchange={() => majReglages({ explorer: { ...calques, chefLieu: !calques.chefLieu } })}>Préfecture</ChoiceRow>
		</div>
	{:else}
		<div class="zoom">
			<IconButton label="Zoomer" disabled={auMax} onclick={() => carte?.zoomer(1.8)}>+</IconButton>
			<IconButton label="Dézoomer" disabled={auMin} onclick={() => carte?.zoomer(1 / 1.8)}>−</IconButton>
		</div>
	{/if}

	{#if !selection}
		{#if tiroir}<button type="button" class="voile clair" aria-label="Fermer le sélecteur de territoire" onclick={() => (tiroir = false)}></button>{/if}
		<div class={['tiroir', { ouvert: tiroir }]}>
			<button type="button" class="onglet" aria-expanded={tiroir} aria-label={tiroir ? 'Fermer le sélecteur de territoire' : 'Ouvrir le sélecteur de territoire'} onclick={() => (tiroir = !tiroir)}>
				<Icon nom={tiroir ? 'bas' : 'haut'} taille={16} />Territoires
			</button>
			{#if tiroir}
				<div class="tuiles">
					<TerritoryTile codes={HEXAGONE} nom="Hexagone" onclick={() => aller(HEXAGONE)} />
					<TerritoryTile codes={PETITE_COURONNE} nom="Paris" onclick={() => aller(PETITE_COURONNE)} />
					{#each OUTRE_MER as code (code)}
						<TerritoryTile {code} onclick={() => aller([code])} />
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	{#if t}
		<section class="sheet fiche" bind:this={fiche} aria-label="Fiche : {t.nom}">
			<div class="poignee" aria-hidden="true"></div>
			<div class="tete">
				<img class="photo" src="/photos/{t.photo.fichier}" alt="{t.chefLieu}, {t.libelleChefLieu.toLowerCase()} : photo" width="120" height="120" loading="lazy" />
				<div class="identite">
					<div class="ligne-nom"><div class="numero">{t.code}</div><h2>{t.nom}</h2></div>
					<div class="region">{estOutreMer(t.code) ? 'Outre-mer' : region(t.region).nom}</div>
					<div class="credit">Photo : {t.photo.auteur || 'auteur inconnu'}{t.photo.licence ? `, ${t.photo.licence}` : ''}, via Wikimedia Commons</div>
				</div>
				<button type="button" class="fermer" aria-label="Fermer la fiche" onclick={fermerFiche}><Icon nom="croix" taille={18} /></button>
			</div>
			<div class="cellules">
				<div><div class="cle">{libelleType('chefLieu', t.code)}</div><div class="val">{t.chefLieu}</div></div>
				<div><div class="cle">Population</div><div class="val">{t.population.toLocaleString('fr-FR')}</div></div>
				{#if t.gentile}<div><div class="cle">Gentilé</div><div class="val">{t.gentile}</div></div>{/if}
			</div>
			{#if t.resume}<p class="resume">{t.resume}</p>{/if}
			<div>
				<div class="section-label">Ma progression</div>
				{#if progression.length}
					<div class="barres">
						{#each progression as p (p.type)}
							<div class="barre"><span class="nom">{libelleType(p.type, t.code)}</span><span class="piste"><span class={p.couleur} style:width="{p.part}%"></span></span><span class="part">{p.texte}</span></div>
						{/each}
					</div>
				{:else}
					<div class="hint">Pas encore commencé.</div>
				{/if}
			</div>
			<a class="btn btn-dark" href={t.wikipedia} target="_blank" rel="noopener"><Icon nom="externe" taille={18} />Lire sur Wikipédia</a>
		</section>
	{/if}

	{#if recherche}
		<div class="recherche">
			<button type="button" class="voile" aria-label="Fermer la recherche" onclick={() => (recherche = false)}></button>
			<div class="zone">
				<div class="barre-recherche">
					<IconButton icone="croix" label="Fermer la recherche" onclick={() => (recherche = false)} />
					<label class="champ">
						<span class="loupe"><Icon nom="recherche" taille={18} /></span>
						<input bind:this={champ} bind:value={requete} aria-label="Rechercher un département, un numéro ou une préfecture" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" onkeydown={(e) => { if (e.key === 'Enter' && resultats[0]) void ouvrir(resultats[0].territoire.code); if (e.key === 'Escape') recherche = false; }} />
					</label>
				</div>
				{#if resultats.length}
					<div class="resultats">
						{#each resultats as r (r.territoire.code)}
							{const nom = $derived(morceaux(r.territoire.nom, r.champ === 'nom' ? r.surlignage : null))}
							{const chef = $derived(morceaux(r.territoire.chefLieu, r.champ === 'chefLieu' ? r.surlignage : null))}
							<button type="button" onclick={() => ouvrir(r.territoire.code)}>
								<span class={['num', { trouve: r.champ === 'numero' }]}>{r.territoire.code}</span>
								<span class="textes">
									<span class="nom">{nom[0]}<mark>{nom[1]}</mark>{nom[2]}</span>
									<span class="chef">{chef[0]}<mark>{chef[1]}</mark>{chef[2]}</span>
								</span>
								<span class="fleche"><Icon nom="suivant" taille={18} /></span>
							</button>
						{/each}
					</div>
				{:else if requete.trim()}
					<div class="resultats vide">Aucun territoire trouvé.</div>
				{/if}
			</div>
		</div>
	{/if}
	{/if}
</div>

<style>
	.explorer { position: fixed; inset: 0; background: var(--sea); overflow: hidden; }
	.explorer.masque { visibility: hidden; }

	/* Accueil : titre et boutons posés sur la carte qui défile */
	.haut, .modes { position: absolute; left: 12px; right: 12px; max-width: 456px; margin: 0 auto; animation: apparition 0.2s ease-out; }
	/* le titre est centré sur l'écran : la même réserve des deux côtés, l'avatar tient dans celle de droite */
	.haut { top: calc(14px + env(safe-area-inset-top)); background: var(--surface); border-radius: var(--r-lg); box-shadow: var(--shadow-btn); padding: 10px 62px; }
	.app { font-size: var(--fs-xl); white-space: normal; text-align: center; }
	.avatar { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); width: 44px; height: 44px; flex: none; border-radius: 50%; background: var(--yellow); box-shadow: var(--shadow-btn-accent); display: flex; align-items: center; justify-content: center; text-decoration: none; color: var(--ink); font-weight: 900; font-size: var(--fs-md); }
	.couronne { position: absolute; left: 50%; top: -13px; transform: translateX(-50%); z-index: 1; }
	.modes { bottom: calc(14px + env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); }
	.modes :global(.large) { grid-column: 1 / -1; }
	.modes :global(.btn) { padding: 0 var(--sp-2); }
	.modes :global(svg) { flex: none; }
	header { position: absolute; left: 12px; right: 12px; top: calc(14px + env(safe-area-inset-top)); display: flex; align-items: center; gap: var(--sp-2); max-width: 456px; margin: 0 auto; }
	.espace { flex: 1; }
	h1 { font-weight: 900; line-height: 1.2; }
	.zoom { position: absolute; right: 12px; top: calc(74px + env(safe-area-inset-top)); display: flex; flex-direction: column; gap: var(--sp-2); }
	.voile { position: absolute; inset: 0; border: 0; background: var(--ink); opacity: 0.35; }
	.voile.clair { opacity: 0; }
	.affichage { position: absolute; right: 12px; top: calc(70px + env(safe-area-inset-top)); width: 230px; background: var(--surface); border-radius: var(--r-md); box-shadow: var(--shadow-modal); padding: 12px; display: flex; flex-direction: column; gap: 6px; animation: apparition 0.15s ease-out; }

	.tiroir { position: absolute; left: 0; right: 0; bottom: 0; }
	.tiroir.ouvert { background: var(--surface); border-radius: var(--r-xl) var(--r-xl) 0 0; box-shadow: var(--shadow-sheet); padding: 6px 0 calc(14px + env(safe-area-inset-bottom)); animation: montee 0.2s ease-out; }
	.onglet { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 132px; height: calc(32px + min(env(safe-area-inset-bottom), 14px)); padding: 0; border: 0; background: var(--surface); border-radius: var(--r-lg) var(--r-lg) 0 0; box-shadow: var(--shadow-sheet); display: flex; align-items: center; justify-content: center; gap: var(--sp-2); font-family: inherit; font-size: var(--fs-sm); font-weight: 800; color: var(--ink); }
	.tiroir.ouvert .onglet { bottom: auto; top: -44px; height: 46px; clip-path: inset(-20px -20px 0 -20px); }
	.tuiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); padding: 10px var(--page-x) 0; max-width: 448px; margin: 0 auto; }
	.tuiles :global(.tuile) { background: var(--field); }

	.fiche { position: absolute; left: 0; right: 0; bottom: 0; max-height: 72dvh; overflow-y: auto; padding: 10px 20px calc(20px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: var(--sp-3); animation: montee 0.22s ease-out; }
	.fiche > * { width: 100%; max-width: 440px; margin-left: auto; margin-right: auto; box-sizing: border-box; }
	.poignee { width: 40px !important; height: 5px; flex: none; border-radius: var(--r-pill); background: var(--neutral); }
	.tete { display: flex; gap: var(--sp-4); align-items: flex-start; }
	.photo { width: 120px; height: 120px; flex: none; border-radius: var(--r-md); background: var(--field); object-fit: cover; }
	.identite { flex: 1; min-width: 0; }
	.ligne-nom { display: flex; align-items: center; flex-wrap: wrap; gap: var(--sp-2); margin: 2px 0; }
	.numero { font-size: var(--fs-lg); font-weight: 900; background: var(--accent); color: var(--white); border-radius: var(--r-sm); padding: 3px 9px; flex: none; }
	h2 { font-size: var(--fs-xxl); font-weight: 900; line-height: 1.1; overflow-wrap: anywhere; }
	.region { font-size: var(--fs-md); color: var(--muted); }
	.credit { font-size: var(--fs-xs); color: var(--muted); margin-top: var(--sp-2); line-height: 1.35; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	.fermer { width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--field); display: flex; align-items: center; justify-content: center; flex: none; }
	.cellules { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2); }
	.cellules > div { background: var(--field); border-radius: var(--r-md); padding: 10px; min-width: 0; }
	.cle { font-size: var(--fs-xs); font-weight: 800; color: var(--muted); text-transform: uppercase; }
	.val { font-size: var(--fs-md); font-weight: 900; overflow-wrap: anywhere; }
	.resume { font-size: var(--fs-sm); line-height: 1.45; }
	.fiche .section-label { margin-bottom: 6px; }
	.barres { display: flex; flex-direction: column; gap: var(--sp-2); }
	.barre { display: flex; align-items: center; gap: var(--sp-2); font-size: var(--fs-md); font-weight: 700; }
	.barre .nom { width: 84px; }
	.piste { flex: 1; height: 10px; border-radius: var(--r-pill); background: var(--neutral); overflow: hidden; }
	.piste span { display: block; height: 100%; }
	.piste .appris { background: var(--teal); }
	.piste .enCours { background: var(--yellow-strong); }
	.piste .oublie { background: var(--st-forgot); }
	.part { width: 62px; text-align: right; }
	.fiche .btn { flex: none; }

	.recherche { position: absolute; inset: 0; }
	.zone { position: absolute; left: 12px; right: 12px; top: calc(14px + env(safe-area-inset-top)); display: flex; flex-direction: column; gap: var(--sp-2); max-width: 456px; margin: 0 auto; }
	.barre-recherche { display: flex; gap: var(--sp-2); align-items: center; }
	.champ { flex: 1; height: 48px; border-radius: var(--r-md); background: var(--surface); display: flex; align-items: center; gap: var(--sp-2); padding: 0 12px; border: 2px solid var(--accent); box-sizing: border-box; }
	.loupe { display: flex; color: var(--muted); }
	.champ input { flex: 1; min-width: 0; border: 0; outline: none; font-size: var(--fs-lg); font-weight: 800; color: var(--ink); background: transparent; }
	.resultats { background: var(--surface); border-radius: var(--r-lg); overflow-y: auto; max-height: calc(100dvh - 120px); box-shadow: var(--shadow-modal); }
	.resultats.vide { padding: 16px; font-size: var(--fs-md); font-weight: 700; color: var(--muted); text-align: center; }
	.resultats button { width: 100%; display: flex; align-items: center; gap: var(--sp-3); min-height: 56px; padding: 0 14px; border: 0; border-top: 1px solid var(--line); background: none; font-family: inherit; color: var(--ink); text-align: left; }
	.resultats button:first-child { border-top: 0; }
	.num { width: 36px; font-size: var(--fs-md); font-weight: 900; }
	.num.trouve { color: var(--accent-strong); }
	.textes { flex: 1; min-width: 0; }
	.textes .nom { display: block; font-size: var(--fs-md); font-weight: 900; }
	.chef { display: block; font-size: var(--fs-sm); color: var(--muted); font-weight: 700; }
	mark { background: var(--accent-tint); border-radius: var(--r-xs); color: inherit; }
	.fleche { display: flex; color: var(--outline); }
</style>
