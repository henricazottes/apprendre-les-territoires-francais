<script lang="ts">
	import { onMount } from 'svelte';
	import Header from '#lib/components/Header.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import PrenomModal from '#lib/components/PrenomModal.svelte';
	import TerritoryTile from '#lib/components/TerritoryTile.svelte';
	import { HEXAGONE, OUTRE_MER, PETITE_COURONNE, REGIONS, unionBBox } from '#lib/data/index.ts';
	import { lireCaracs } from '#lib/db/partie.ts';
	import { db } from '#lib/db/schema.ts';
	import { regionComplete, statutTerritoire, type Caracs } from '#lib/domain/learning.ts';
	import { PALIERS, TOTAL, niveau, prochainPalier } from '#lib/domain/levels.ts';
	import { etat } from '#lib/etat.svelte.ts';

	let caracs = $state<Caracs>(new Map());
	let jours = $state<Set<string>>(new Set());
	let aJoue = $state(false);
	let edition = $state(false);
	let pret = $state(false);

	const cleJour = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
	onMount(async () => {
		caracs = await lireCaracs();
		const sessions = await db.sessions.toArray();
		const entrainements = sessions.filter((s) => s.mode === 'entrainement');
		jours = new Set(entrainements.map((s) => cleJour(new Date(s.date))));
		aJoue = entrainements.length > 0;
		pret = true;
	});

	const appris = $derived(etat.profil.apprisUneFois.length);
	const niv = $derived(niveau(appris));
	const palier = $derived(prochainPalier(appris));
	// Les paliers sont espacés régulièrement sur la jauge, y compris le dernier (100 → 107)
	const position = (n: number) => {
		const i = PALIERS.findLastIndex((p) => p <= n);
		const suivant = PALIERS[i + 1];
		return ((i + (suivant ? (n - PALIERS[i]) / (suivant - PALIERS[i]) : 0)) / (PALIERS.length - 1)) * 100;
	};
	const objectif = $derived(palier ? `${palier.reste === 1 ? "Plus qu'1 territoire" : `Plus que ${palier.reste} territoires`} avant ${palier.libelle}` : 'France complète !');

	const COULEURS = { appris: 'var(--st-learned)', enCours: 'var(--st-progress)', oublie: 'var(--st-forgot)', nouveau: 'var(--st-new)' } as const;
	const BANDEAUX = { appris: 'appris', enCours: 'enCours', oublie: 'oublie', nouveau: 'neutre' } as const;
	const couleur = (code: string) => COULEURS[statutTerritoire(code, caracs)];
	const completes = $derived(REGIONS.filter((r) => r.code !== 'OM' && regionComplete(r.territoires, caracs)).map((r) => r.code));
	const omComplet = $derived(regionComplete(OUTRE_MER, caracs));

	// Courbe : caractéristiques apprises, cumulées sur 8 semaines
	const SEMAINES = 8;
	const courbe = $derived.by(() => {
		const dates = [...caracs.values()].filter((c) => c.statut === 'appris' && c.apprisLe).map((c) => new Date(c.apprisLe!).getTime());
		const fin = Date.now();
		const valeurs = Array.from({ length: SEMAINES + 1 }, (_, i) => {
			const borne = fin - (SEMAINES - i) * 7 * 86_400_000;
			return dates.filter((d) => d <= borne).length;
		});
		const max = Math.max(1, ...valeurs);
		const points = valeurs.map((v, i) => [4 + (i / SEMAINES) * 326, 100 - (v / max) * 78] as [number, number]);
		return { valeurs, points, trace: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), dernier: valeurs[SEMAINES] };
	});

	// Calendrier du mois
	const aujourdhui = new Date();
	let mois = $state(new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1));
	const moisCourant = $derived(mois.getFullYear() === aujourdhui.getFullYear() && mois.getMonth() === aujourdhui.getMonth());
	const titreMois = $derived(mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase()));
	const cases = $derived.by(() => {
		const nb = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
		const decalage = (mois.getDay() + 6) % 7; // lundi en premier
		return {
			vides: Array.from({ length: decalage }, (_, i) => i),
			jours: Array.from({ length: nb }, (_, i) => {
				const d = new Date(mois.getFullYear(), mois.getMonth(), i + 1);
				return { n: i + 1, etat: d > aujourdhui ? 'futur' : jours.has(cleJour(d)) ? 'oui' : 'non' };
			})
		};
	});
	const nbJours = $derived(cases.jours.filter((j) => j.etat === 'oui').length);
	const decaler = (n: number) => (mois = new Date(mois.getFullYear(), mois.getMonth() + n, 1));
</script>

<div class="screen profil">
	<Header titre="Profil" href="/">
		{#snippet action()}<IconButton class="droite" icone="engrenage" label="Réglages" href="/profil/reglages" />{/snippet}
	</Header>

	<div class="identite">
		<div class="avatar">{(etat.profil.prenom.trim()[0] ?? '?').toUpperCase()}</div>
		<div class="textes">
			<div class="nom"><h2>{etat.profil.prenom}</h2><button type="button" class="crayon" aria-label="Modifier le nom" onclick={() => (edition = true)}><Icon nom="crayon" taille={18} /></button></div>
			<div class="niveau">{niv.libelle}</div>
		</div>
	</div>

	<section class="card compteur">
		<div class="total"><span class="grand">{appris}</span><span class="sur"> / {TOTAL}</span></div>
		<div class="legende-total">territoires appris</div>
		<div class="paliers" role="img" aria-label="{appris} territoires appris sur {TOTAL}">
			<div class="piste"></div>
			<div class="fait" style:width="{position(appris)}%"></div>
			{#each PALIERS as p (p)}
				<div class={['palier', { atteint: appris >= p }]} style:left="{position(p)}%">
					<span class="point">{#if appris >= p && p > 0}<Icon nom="coche" taille={12} epaisseur={4} />{/if}</span>
					<span class="valeur">{p}</span>
				</div>
			{/each}
		</div>
		<div class="objectif">{objectif}</div>
	</section>

	<section class="card serre">
		<h2 class="titre">Ma carte</h2>
		<div class="sous">Hexagone</div>
		<div class="carte">
			<MapView {couleur} contoursRegions regionsCompletes={completes} label="Carte de progression par département" marge={0.02} />
			<div class="encart">
				<div class="mini"><MapView codes={HEXAGONE} cadre={unionBBox(PETITE_COURONNE)} marge={0.04} couleur={(c) => (PETITE_COURONNE.includes(c) ? couleur(c) : 'var(--bg)')} label="Encart Paris et petite couronne" /></div>
				<div class="nom-encart">Paris</div>
			</div>
		</div>
		<div class="sous om">Outre-mer{#if omComplet}<span class="complet" aria-label="Outre-mer complet"><Icon nom="coche" taille={11} epaisseur={4} /></span>{/if}</div>
		<div class="tuiles">
			{#each OUTRE_MER as code (code)}
				<TerritoryTile {code} bandeau={BANDEAUX[statutTerritoire(code, caracs)]} {couleur} contour="var(--map-border)" numero={false} href="/explorer?t={code}" />
			{/each}
		</div>
		<div class="legende">
			<span><i class="appris"></i>Appris</span>
			<span><i class="en-cours"></i>En cours</span>
			<span><i class="oublie"></i>Oubliés</span>
			<span><i class="nouveau"></i>Pas commencé</span>
			<span><b class="complet"><Icon nom="coche" taille={11} epaisseur={4} /></b>Région complète</span>
		</div>
	</section>

	<section class="card serre">
		<div class="entete"><h2 class="titre">Progression</h2>{#if aJoue}<span class="note">Caractéristiques apprises · {SEMAINES} semaines</span>{/if}</div>
		{#if aJoue}
			<svg class="courbe" viewBox="0 0 334 110" role="img" aria-label="Courbe de {courbe.valeurs[0]} à {courbe.dernier} caractéristiques apprises">
				<path class="aire" d="{courbe.trace} L330 104 L4 104 Z" />
				<path class="trait" d={courbe.trace} />
				<circle cx={courbe.points[SEMAINES][0]} cy={courbe.points[SEMAINES][1]} r="5" />
				<text x={courbe.points[SEMAINES][0] - 4} y={Math.max(12, courbe.points[SEMAINES][1] - 10)}>{courbe.dernier}</text>
			</svg>
		{:else if pret}
			<div class="vide">Votre courbe de progression apparaîtra après votre premier entraînement.</div>
		{/if}
	</section>

	<section class="card serre">
		<div class="mois">
			<IconButton taille="xs" icone="retour" label="Mois précédent" onclick={() => decaler(-1)} />
			<h2 class="titre centre">{titreMois}</h2>
			<IconButton taille="xs" icone="suivant" label="Mois suivant" disabled={moisCourant} onclick={() => decaler(1)} />
		</div>
		<div class="note centre">Jours d'entraînement · {nbJours} ce mois-ci</div>
		<div class="grille">
			{#each ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as j, i (i)}<span>{j}</span>{/each}
			{#each cases.vides as v (v)}<span></span>{/each}
			{#each cases.jours as j (j.n)}<span class="jour {j.etat}">{j.n}</span>{/each}
		</div>
		<div class="legende">
			<span><i class="appris"></i>Entraînement</span>
			<span><i class="nouveau"></i>Pas d'entraînement</span>
		</div>
	</section>
</div>

{#if edition}<PrenomModal onfermer={() => (edition = false)} />{/if}

<style>
	.profil { padding-bottom: 24px; gap: var(--sp-4); }
	.profil > :global(*:not(header)) { margin-left: var(--page-x); margin-right: var(--page-x); }
	.profil :global(.droite) { margin-left: auto; }
	.identite { display: flex; align-items: center; gap: var(--sp-4); }
	.avatar { width: 64px; height: 64px; border-radius: 50%; background: var(--yellow); display: flex; align-items: center; justify-content: center; font-size: var(--fs-xxl); font-weight: 900; flex: none; }
	.textes { flex: 1; min-width: 0; }
	.nom { display: flex; align-items: center; gap: var(--sp-2); }
	.nom h2 { font-size: var(--fs-xl); font-weight: 900; overflow-wrap: anywhere; }
	.crayon { width: 44px; height: 44px; margin: -6px; border: 0; background: transparent; padding: 0; display: flex; align-items: center; justify-content: center; color: var(--muted); }
	.niveau { font-size: var(--fs-md); color: var(--muted); }

	.compteur { padding: 14px 14px 12px; }
	.total { text-align: center; line-height: 1; }
	.grand { font-size: var(--fs-hero); font-weight: 900; }
	.sur { font-size: var(--fs-lg); font-weight: 800; color: var(--muted); }
	.legende-total, .objectif { text-align: center; font-size: var(--fs-sm); font-weight: 700; color: var(--muted); }
	.legende-total { margin-top: var(--sp-1); }
	.paliers { position: relative; height: 46px; margin: 14px 14px 0; }
	.piste, .fait { position: absolute; left: 0; top: 7px; height: 6px; border-radius: var(--r-pill); }
	.piste { width: 100%; background: var(--line); }
	.fait { background: var(--teal); }
	.palier { position: absolute; top: 0; width: 0; }
	.point { position: absolute; left: -6px; top: 4px; width: 12px; height: 12px; border-radius: 50%; background: var(--neutral); display: flex; align-items: center; justify-content: center; color: var(--white); }
	.palier.atteint .point { left: -10px; top: 0; width: 20px; height: 20px; background: var(--teal); }
	.valeur { position: absolute; left: -14px; top: 26px; width: 28px; text-align: center; font-size: var(--fs-xs); font-weight: 800; color: var(--outline); }
	.palier.atteint .valeur { color: var(--teal-ink); }

	.serre { padding: 12px; }
	.titre { font-size: var(--fs-md); font-weight: 900; }
	.titre.centre { flex: 1; text-align: center; }
	.sous { font-size: var(--fs-sm); font-weight: 800; color: var(--muted); margin: 4px 0; }
	.sous.om { margin: 6px 0; display: flex; align-items: center; gap: var(--sp-2); }
	.carte { position: relative; height: 324px; }
	.encart { position: absolute; left: 0; bottom: 0; width: 66px; background: var(--bg); border-radius: var(--r-sm); overflow: hidden; }
	.mini { height: 56px; }
	.nom-encart { font-size: var(--fs-xs); font-weight: 800; text-align: center; padding-bottom: 3px; }
	.tuiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); }
	.tuiles :global(.tuile) { background: var(--field); }
	.legende { display: flex; flex-wrap: wrap; gap: var(--sp-2) var(--sp-3); font-size: var(--fs-sm); font-weight: 700; margin-top: 10px; }
	.legende span { display: flex; align-items: center; gap: var(--sp-1); }
	.legende i { width: 12px; height: 12px; border-radius: var(--r-xs); }
	i.appris { background: var(--st-learned); }
	i.en-cours { background: var(--st-progress); }
	i.oublie { background: var(--st-forgot); }
	i.nouveau { background: var(--st-new); }
	.complet { width: 16px; height: 16px; border-radius: 50%; background: var(--teal-ink); color: var(--white); display: inline-flex; align-items: center; justify-content: center; }

	.entete { display: flex; justify-content: space-between; align-items: baseline; gap: var(--sp-2); }
	.note { font-size: var(--fs-sm); font-weight: 700; color: var(--muted); }
	.note.centre { text-align: center; margin-bottom: 10px; }
	.courbe { display: block; width: 100%; margin-top: var(--sp-2); }
	.courbe .aire { fill: var(--accent-soft); }
	.courbe .trait { fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
	.courbe circle { fill: var(--accent); }
	.courbe text { font-family: var(--font); font-size: var(--fs-sm); font-weight: 800; fill: var(--ink); text-anchor: end; }
	.vide { height: 110px; margin-top: var(--sp-2); border-radius: var(--r-md); background: var(--field); display: flex; align-items: center; justify-content: center; text-align: center; font-size: var(--fs-sm); font-weight: 700; color: var(--muted); padding: 0 20px; }
	.mois { display: flex; align-items: center; gap: var(--sp-2); margin-bottom: var(--sp-1); }
	.grille { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--sp-1); font-size: var(--fs-xs); font-weight: 800; text-align: center; color: var(--muted); }
	.jour { height: 30px; border-radius: var(--r-xs); display: flex; align-items: center; justify-content: center; }
	.jour.oui { background: var(--teal); color: var(--white); }
	.jour.non { background: var(--neutral); color: var(--muted); }
	.jour.futur { background: var(--field); color: var(--outline); }
</style>
