<script lang="ts">
	import Header from '#lib/components/Header.svelte';
	import { TERRITOIRES } from '#lib/data/index.ts';
</script>

{#snippet ligne(titre: string, texte: string)}
	<div class="ligne"><div class="titre">{titre}</div><div class="hint">{texte}</div></div>
{/snippet}

<div class="screen">
	<Header titre="Crédits et licences" href="/profil/reglages" />
	<div class="contenu">
		<section>
			<div class="section-label">Textes et données</div>
			<div class="groupe">
				{@render ligne('Wikipédia', 'Résumés des territoires · licence CC BY-SA 4.0')}
				{@render ligne('Wikidata', 'Préfectures, chefs-lieux, population, gentilés · domaine public (CC0)')}
			</div>
		</section>
		<section>
			<div class="section-label">Cartes</div>
			<div class="groupe">
				{@render ligne('IGN, Admin Express', "Contours des départements de l'Hexagone, via le projet france-geojson · Licence Ouverte")}
				{@render ligne('Natural Earth', 'Outre-mer et carte du monde · domaine public')}
			</div>
		</section>
		<section>
			<div class="section-label">Photos (Wikimedia Commons)</div>
			<div class="groupe">
				{#each TERRITOIRES as t (t.code)}
					<a class="ligne" href={t.photo.source} target="_blank" rel="noopener">
						<div class="titre">{t.nom} · {t.chefLieu}</div>
						<div class="hint">Photo : {t.photo.auteur || 'auteur inconnu'} · {t.photo.licence || 'licence sur Wikimedia Commons'}</div>
					</a>
				{/each}
			</div>
		</section>
		<div class="hint pied">Les textes et photos sont repris tels quels, ou recadrés.<br />Version {__APP_VERSION__}</div>
	</div>
</div>

<style>
	.contenu { padding: 0 var(--page-x) 24px; display: flex; flex-direction: column; gap: var(--sp-4); }
	.section-label { margin: 0 4px 6px; }
	.groupe { background: var(--surface); border-radius: var(--r-lg); overflow: hidden; }
	.ligne { display: block; padding: 12px 14px; border-top: 1px solid var(--line); text-decoration: none; color: var(--ink); }
	.ligne:first-child { border-top: 0; }
	.titre { font-size: var(--fs-md); font-weight: 900; }
	.ligne .hint { font-size: var(--fs-sm); margin-top: 2px; line-height: 1.4; overflow-wrap: anywhere; }
	.pied { text-align: center; }
</style>
