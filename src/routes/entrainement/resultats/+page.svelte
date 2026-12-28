<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { apercu } from '#lib/apercu.ts';
	import Button from '#lib/components/Button.svelte';
	import Couronne from '#lib/components/Couronne.svelte';
	import Decor from '#lib/components/Decor.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import NiveauModal from '#lib/components/NiveauModal.svelte';
	import ScoreRing from '#lib/components/ScoreRing.svelte';
	import { cleDeTri, libelleType, region, territoire } from '#lib/data/index.ts';
	import { abandonner, demarrerEntrainement } from '#lib/db/partie.ts';
	import { db } from '#lib/db/schema.ts';
	import { TOTAL, niveau, prochainPalier } from '#lib/domain/levels.ts';
	import type { SessionTerminee, TypeCarac } from '#lib/domain/types.ts';

	let s = $state<SessionTerminee | null>(null);
	let occupe = $state(false);
	/*
	 * Niveau gagné, région terminée, nouveaux départements, France complète (les 107 territoires
	 * appris, en grande pompe) : chacun s'annonce dans sa popup, l'une après l'autre, à la première ouverture des résultats. Leurs cartes restent dans la page.
	 */
	type Fete = 'niveau' | 'region' | 'nouveaux' | 'complete';
	let fetes = $state<Fete[]>([]);
	const fermerFete = () => (fetes = fetes.slice(1));

	/** Aperçu de développement : une session inventée, qui vient de franchir un niveau ou d'apprendre le 107e territoire */
	function inventee(niveauAtteint: number | null): SessionTerminee {
		const apres = niveauAtteint === null ? TOTAL : niveauAtteint * 10;
		const progression = ['22', '29', '35', '56'].map((code) => ({ code, types: { nom: 'progres', chefLieu: 'progres', lieu: 'egal' } as const }));
		return { id: 'apercu', date: new Date().toISOString(), mode: 'entrainement', sousMode: 'histoire', score: 12, total: 12, territoires: ['22', '29', '35', '56'], bilan: { niveauAtteint, apprisAvant: apres - 2, apprisApres: apres, nouveaux: [], caracsApprises: [], progression, regionComplete: null } };
	}

	onMount(async () => {
		for (const [nom, n] of [['france-complete', null], ['niveau-10', 10], ['niveau', 3]] as const) {
			if (apercu(page.url, nom)) {
				s = inventee(n);
				fetes = [n === null ? 'complete' : 'niveau'];
				return;
			}
		}
		const id = page.url.searchParams.get('s');
		const trouvee = id ? await db.sessions.get(id) : (await db.sessions.orderBy('date').reverse().filter((x) => x.mode === 'entrainement').first());
		if (!trouvee || !trouvee.bilan) await goto('/entrainement', { replaceState: true });
		else {
			s = trouvee;
			const b = trouvee.bilan, vues = `fetes:${trouvee.id}`;
			if (!sessionStorage.getItem(vues)) {
				sessionStorage.setItem(vues, '1');
				fetes = [...(b.niveauAtteint !== null ? ['niveau' as const] : []), ...(b.regionComplete ? ['region' as const] : []), ...(b.nouveaux.length ? ['nouveaux' as const] : []), ...(b.apprisAvant < TOTAL && b.apprisApres >= TOTAL ? ['complete' as const] : [])];
			}
		}
	});

	const bilan = $derived(s?.bilan);
	const part = $derived(s && s.total ? s.score / s.total : 0);
	const titre = $derived(part >= 0.8 ? 'Bravo !' : part >= 0.5 ? 'Bien joué !' : 'On continue !');
	// la carte du niveau gagné : celle des 107 territoires a la sienne, « France complète »
	const niv = $derived(bilan ? niveau(Math.min(bilan.apprisApres, TOTAL - 1)) : null);
	const palier = $derived(bilan ? prochainPalier(bilan.apprisApres) : null);

	const COLONNES: { type: TypeCarac; titre: string }[] = [
		{ type: 'nom', titre: 'Nom' },
		{ type: 'numero', titre: 'N°' },
		{ type: 'chefLieu', titre: 'Préf.' },
		{ type: 'lieu', titre: 'Lieu' }
	];
	const colonnes = $derived(COLONNES.filter((c) => bilan?.progression.some((p) => p.types[c.type])));
	const SIGNES = { numero: '#', nom: 'Aa', chefLieu: '⌂', lieu: '◎' } as const;

	// Caractéristiques apprises, regroupées par territoire
	const apprises = $derived.by(() => {
		const parCode = new Map<string, TypeCarac[]>();
		for (const c of bilan?.caracsApprises ?? []) parCode.set(c.code, [...(parCode.get(c.code) ?? []), c.type]);
		return [...parCode].sort((a, b) => cleDeTri(a[0]) - cleDeTri(b[0]));
	});

	async function nouvelle() {
		if (!s || occupe) return;
		occupe = true;
		try {
			await abandonner('entrainement');
			const sousMode = s.sousMode === 'custom' ? 'custom' : 'histoire';
			const session = await demarrerEntrainement(sousMode);
			await goto(session ? '/entrainement/session' : `/entrainement${sousMode === 'custom' ? '?mode=custom' : ''}`);
		} finally {
			occupe = false;
		}
	}
</script>

{#if s && bilan}
	<div class="screen resultats">
		<Decor />
		<div class="haut">
			<IconButton class="fermer" icone="croix" label="Fermer et revenir à l'accueil" href="/" />
			<div class="anneau"><ScoreRing score={s.score} total={s.total} /></div>
			<h1>{titre}</h1>
		</div>

		<div class="cartes">
			{#if bilan.niveauAtteint !== null && niv}
				<section class="card niveau">
					<div class="medaille"><span class="niv">NIV.</span><span class="chiffre">{niv.niveau}</span></div>
					<div class="corps">
						<h2>Niveau {niv.niveau} atteint !</h2>
						<div class="doux">Vous êtes maintenant <strong>{niv.titre}</strong></div>
						<div class="jauge"><div style:width="{(bilan.apprisApres / TOTAL) * 100}%"></div></div>
						<div class="mini">{bilan.apprisApres} / {TOTAL} territoires{#if palier} · prochain palier : {palier.seuil}{/if}</div>
					</div>
				</section>
			{/if}

			{#if bilan.apprisAvant < TOTAL && bilan.apprisApres >= TOTAL}
				<section class="card ligne"><span class="pastille"><Couronne taille={26} /></span><div><h2>France complète</h2><div class="texte">Vous êtes <strong>{niveau(TOTAL).titre}</strong> : la couronne orne votre profil.</div></div></section>
			{/if}

			{#if bilan.regionComplete}
				<section class="card ligne"><span class="pastille etoile">★</span><div><h2>Région complète</h2><div class="texte">Vous choisirez la suivante à la prochaine session.</div></div></section>
			{/if}

			{#if bilan.nouveaux.length}
				<section class="card ligne">
					<span class="pastille">+{bilan.nouveaux.length}</span>
					<div>
						<h2>Nouveaux départements</h2>
						<div class="texte"><strong>{bilan.nouveaux.length > 1 ? `${bilan.nouveaux.length} nouveaux départements` : '1 nouveau département'}</strong> à découvrir à la prochaine session !</div>
					</div>
				</section>
			{/if}

			{#if apprises.length}
				<section class="card liste">
					<div class="tete"><h2>Caractéristiques apprises</h2><span class="plus">+{bilan.caracsApprises.length}</span></div>
					{#each apprises as [code, types] (code)}
						<div class="rang">
							<span class="num">{code}</span>
							<div class="corps">
								<div class="nom">{territoire(code).nom}</div>
								<div class="puces">{#each types as t (t)}<span class="puce {t}">{SIGNES[t]} {libelleType(t, code)}</span>{/each}</div>
							</div>
						</div>
					{/each}
				</section>
			{/if}

			<section class="card">
				<h2 class="titre-tableau">Progression par département</h2>
				<div class="defile">
					<div class="tableau" style:grid-template-columns="150px repeat({colonnes.length}, 52px)" role="table" aria-label="Progression par département">
						<div role="row" class="contents">
							<span class="fixe" role="columnheader"></span>
							{#each colonnes as c (c.type)}<span class="entete" role="columnheader">{c.titre}</span>{/each}
						</div>
						{#each bilan.progression as p (p.code)}
							<div role="row" class="contents">
								<span class="fixe" role="rowheader">{p.code} {territoire(p.code).nom}</span>
								{#each colonnes as c (c.type)}
									{const e = $derived(p.types[c.type])}
									<span role="cell" class="signe {e ?? ''}" aria-label={e === 'progres' ? 'en progrès' : e === 'egal' ? 'inchangé' : e === 'recul' ? 'en recul' : 'non posée'}>{e === 'progres' ? '▲' : e === 'egal' ? '=' : e === 'recul' ? '▼' : ''}</span>
								{/each}
							</div>
						{/each}
					</div>
				</div>
			</section>

			<Button disabled={occupe} onclick={nouvelle}>Nouvelle session</Button>
		</div>
	</div>

	{#if fetes[0] === 'complete' || fetes[0] === 'niveau'}
		<NiveauModal appris={bilan.apprisApres} complete={fetes[0] === 'complete'} annonce onfermer={fermerFete} />
	{:else if fetes[0] === 'region' && bilan.regionComplete}
		<Modal label="Région complète" centre onfermer={fermerFete}>
			<div class="fete">
				<div class="medaille grande etoile">★</div>
				<h2 class="titre-fete">Région complète !</h2>
				<p class="texte-fete">Vous connaissez tous les territoires de <strong>{region(bilan.regionComplete).nom}</strong>.</p>
				<p class="mention">Vous choisirez la région suivante à la prochaine session.</p>
				<Button onclick={fermerFete}>Continuer</Button>
			</div>
		</Modal>
	{:else if fetes[0] === 'nouveaux'}
		<Modal label="Nouveaux départements" centre onfermer={fermerFete}>
			<div class="fete">
				<div class="medaille grande jaune">+{bilan.nouveaux.length}</div>
				<h2 class="titre-fete">{bilan.nouveaux.length > 1 ? `${bilan.nouveaux.length} nouveaux départements` : 'Un nouveau département'}</h2>
				<p class="texte-fete">À découvrir à la prochaine session :</p>
				<div class="debloques">
					{#each bilan.nouveaux as code (code)}<span class="debloque"><strong>{code}</strong> {territoire(code).nom}</span>{/each}
				</div>
				<Button onclick={fermerFete}>Continuer</Button>
			</div>
		</Modal>
	{/if}
{/if}

<style>
	.resultats { position: relative; }
	.fete { display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); }
	.fete :global(.btn) { align-self: stretch; margin-top: var(--sp-3); }
	.medaille.grande { width: 96px; height: 96px; margin-bottom: var(--sp-2); animation: pop 0.45s ease-out; }
	.medaille.etoile, .medaille.jaune { background: var(--yellow-tint); color: var(--yellow-ink); font-size: var(--fs-hero); font-weight: 900; }
	.titre-fete { font-size: var(--fs-xl); font-weight: 900; }

	.texte-fete { font-size: var(--fs-md); font-weight: 700; }
	.mention { font-size: var(--fs-sm); font-weight: 700; color: var(--muted); }
	.debloques { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--sp-2); max-height: 40dvh; overflow-y: auto; }
	.debloque { font-size: var(--fs-sm); font-weight: 700; padding: 5px 10px; border-radius: var(--r-pill); background: var(--field); }
	.haut { position: relative; padding: 14px var(--page-x) 6px; text-align: center; }
	.haut :global(.fermer) { position: absolute; left: var(--page-x); top: 14px; }
	.anneau { margin: 52px auto 10px; }
	h1 { margin: 4px 0 20px; font-size: var(--fs-xxl); font-weight: 900; }
	.cartes { position: relative; padding: 18px var(--page-x) 24px; display: flex; flex-direction: column; gap: var(--sp-4); }
	h2 { font-size: var(--fs-md); font-weight: 900; }
	.niveau { display: flex; gap: var(--sp-4); align-items: center; }
	.medaille { width: 58px; height: 58px; flex: none; border-radius: 50%; background: var(--teal); color: var(--white); display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; }
	.niv { font-size: var(--fs-xs); font-weight: 800; }
	.chiffre { font-size: var(--fs-xl); font-weight: 900; }
	.corps { flex: 1; min-width: 0; }
	.doux { font-size: var(--fs-md); font-weight: 700; color: var(--muted); }
	.doux strong { color: var(--ink); }
	.jauge { height: 6px; border-radius: var(--r-pill); background: var(--line); margin-top: var(--sp-2); overflow: hidden; }
	.jauge div { height: 6px; border-radius: var(--r-pill); background: var(--teal); }
	.mini { font-size: var(--fs-xs); color: var(--muted); font-weight: 700; margin-top: var(--sp-1); }
	.ligne { display: flex; gap: var(--sp-3); align-items: center; }
	.pastille { width: 40px; height: 40px; flex: none; border-radius: 50%; background: var(--yellow-tint); display: flex; align-items: center; justify-content: center; font-size: var(--fs-xl); font-weight: 900; color: var(--yellow-ink); }
	.ligne h2 { margin-bottom: 6px; }
	.texte { font-size: var(--fs-md); font-weight: 700; }
	.liste { padding: 14px 14px 4px; }
	.tete { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--sp-1); }
	.plus { font-size: var(--fs-xxl); font-weight: 900; color: var(--teal-ink); line-height: 1; }
	.rang { display: flex; align-items: center; gap: var(--sp-2); padding: 10px 0; border-top: 2px solid var(--field); }
	.num { font-size: var(--fs-md); font-weight: 900; min-width: 30px; }
	.nom { font-size: var(--fs-md); font-weight: 800; margin-bottom: var(--sp-1); }
	.puces { display: flex; gap: var(--sp-2); flex-wrap: wrap; }
	.puce { font-size: var(--fs-sm); font-weight: 800; padding: 4px 9px; border-radius: var(--r-pill); background: var(--accent-tint); }
	.puce.chefLieu { background: var(--yellow-tint); }
	.puce.lieu { background: var(--sea); }
	.puce.nom { background: var(--teal-soft); }
	.titre-tableau { margin-bottom: var(--sp-2); }
	.defile { overflow-x: auto; padding-bottom: var(--sp-1); }
	.tableau { display: grid; width: max-content; gap: 6px 4px; align-items: center; font-size: var(--fs-sm); font-weight: 800; }
	.contents { display: contents; }
	.fixe { position: sticky; left: 0; background: var(--surface); z-index: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.entete { font-size: var(--fs-xs); color: var(--muted); text-align: center; }
	.signe { text-align: center; color: var(--muted); }
	.signe.progres { color: var(--teal-ink); }
	.signe.recul { color: var(--outline); }
</style>
