<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import Decor from '#lib/components/Decor.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import { CODES, REGIONS_LIEN, TRACES, estOutreMer, territoire, unionBBox } from '#lib/data/index.ts';
	import { demarrerQuizz } from '#lib/db/partie.ts';
	import { decoder, dureeEstimee } from '#lib/domain/quiz.ts';
	import { pastilleIndice, pluriel, resumeTerritoires } from '#lib/resume.ts';

	const code = $derived(page.params.code ?? '');
	const q = $derived(decoder(code, CODES, REGIONS_LIEN));
	const de = $derived((page.url.searchParams.get('de') ?? '').trim().slice(0, 30) || null);
	const hexagone = $derived(q ? q.territoires.filter((c) => !estOutreMer(c)) : []);
	const outreMer = $derived(q ? q.territoires.filter(estOutreMer) : []);
	let occupe = $state(false);

	async function relever() {
		if (!q || occupe) return;
		occupe = true;
		await demarrerQuizz(q, code, de, true);
		await goto('/quizz/session');
	}
	const vue = (c: string) => {
		const [x0, y0, x1, y1] = unionBBox([c]);
		return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
	};
</script>

{#if q}
	<div class="screen defi">
		<Decor />
		<div class="page">
			<div class="tete">
				<div class="avatar">
					<div class="lettre">{de ? de[0].toUpperCase() : '?'}</div>
					<div class="badge">Défi !</div>
				</div>
				<h1>{de ? `${de} vous défie !` : 'On vous défie !'}</h1>
				<div class="sous">Vous avez reçu un quizz sur les territoires français.</div>
			</div>

			<section class="card programme">
				<div class="section-label">Au programme</div>
				<div class="apercu">
					{#if hexagone.length}
						<div class="carte"><MapView couleur={(c) => (hexagone.includes(c) ? 'var(--accent)' : 'var(--neutral)')} marge={0.02} label="Carte des départements du quizz" /></div>
					{/if}
					{#if outreMer.length}
						<div class={['tuiles', { large: !hexagone.length }]}>
							{#each outreMer.slice(0, hexagone.length ? 2 : 6) as c (c)}
								<div class="tuile">
									<svg viewBox={vue(c)} aria-hidden="true"><path d={TRACES.territoires[c].d} /></svg>
									<div>{territoire(c).nom}</div>
								</div>
							{/each}
							{#if outreMer.length > (hexagone.length ? 2 : 6)}<div class="tuile plus">+{outreMer.length - (hexagone.length ? 2 : 6)}</div>{/if}
						</div>
					{/if}
				</div>
				<div class="liste">{resumeTerritoires(q.territoires)}</div>
				<div class="pastilles">
					<span>{pluriel(q.params.nbQuestions, 'question', 'questions')}</span>
					<span>{pastilleIndice(q.params.indice)}</span>
					<span>≈ {dureeEstimee(q.params.nbQuestions)} min</span>
				</div>
			</section>

			<div class="bas">
				<Button disabled={occupe} onclick={relever}>Relever le défi</Button>
				<Button variante="link" href="/">Découvrir l'application</Button>
			</div>
		</div>
	</div>
{:else}
	<div class="screen">
		<div class="page invalide">
			<span class="picto"><Icon nom="lienCasse" taille={38} /></span>
			<h1>Ce lien ne fonctionne pas</h1>
			<div class="sous long">Il est incomplet ou a été mal copié. Demandez à la personne qui vous l'a envoyé de le partager à nouveau.</div>
			<div class="bas">
				<Button href="/quizz">Créer mon propre quizz</Button>
				<Button variante="link" href="/">Découvrir l'application</Button>
			</div>
		</div>
	</div>
{/if}

<style>
	.defi { position: relative; }
	.page { position: relative; flex: 1; padding: 52px var(--page-x) 24px; display: flex; flex-direction: column; gap: var(--sp-4); }
	.page.invalide { padding-top: 120px; text-align: center; }
	.tete { text-align: center; }
	.avatar { position: relative; width: 84px; height: 84px; margin: 0 auto; }
	.lettre { width: 84px; height: 84px; border-radius: 50%; background: var(--accent); border: 4px solid var(--white); box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: var(--fs-hero); font-weight: 900; }
	.badge { position: absolute; right: -14px; bottom: -4px; background: var(--ink); color: var(--white); font-size: var(--fs-sm); font-weight: 900; padding: 4px 9px; border-radius: var(--r-pill); border: 3px solid var(--bg); transform: rotate(-6deg); }
	h1 { margin-top: 14px; font-size: var(--fs-xxl); font-weight: 900; line-height: 1.2; overflow-wrap: anywhere; }
	.sous { font-size: var(--fs-md); color: var(--muted); font-weight: 700; margin-top: var(--sp-1); }
	.sous.long { line-height: 1.45; }
	.programme { display: flex; flex-direction: column; gap: var(--sp-2); }
	.apercu { display: flex; gap: var(--sp-2); align-items: stretch; }
	.carte { flex: 1; height: 162px; background: var(--accent-soft); border-radius: var(--r-md); overflow: hidden; }
	.tuiles { width: 92px; display: flex; flex-direction: column; gap: var(--sp-2); }
	.tuiles.large { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.tuile { flex: 1; min-height: 70px; background: var(--accent-soft); border-radius: var(--r-md); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: var(--sp-1); font-size: var(--fs-xs); font-weight: 800; text-align: center; }
	.tuile.plus { flex: none; min-height: 28px; font-size: var(--fs-sm); }
	.tuile svg { width: 46px; height: 40px; }
	.tuile path { fill: var(--ocean); stroke: var(--ocean); stroke-width: 1.2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
	.liste { font-size: var(--fs-md); font-weight: 900; line-height: 1.3; }
	.pastilles { display: flex; gap: var(--sp-2); flex-wrap: wrap; }
	.pastilles span { background: var(--accent-soft); color: var(--accent-text); font-size: var(--fs-sm); font-weight: 800; padding: 6px 10px; border-radius: var(--r-pill); }
	.bas { margin-top: auto; display: flex; flex-direction: column; gap: var(--sp-2); }
	.picto { width: 84px; height: 84px; margin: 0 auto; border-radius: 50%; background: var(--surface); display: flex; align-items: center; justify-content: center; color: var(--accent-text); }
</style>
