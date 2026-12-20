<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/components/Button.svelte';
	import Header from '#lib/components/Header.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PrenomModal from '#lib/components/PrenomModal.svelte';
	import { exporter, importer, lireSauvegarde, reinitialiser, type Apercu } from '#lib/db/sauvegarde.ts';
	import { charger, etat, majReglages, mettreAJour, toast } from '#lib/etat.svelte.ts';
	import { partagerFichier } from '#lib/partage.ts';
	import { pluriel } from '#lib/resume.ts';

	let edition = $state(false);
	let effacer = $state(false);
	// brut : la sauvegarde est écrite telle quelle dans IndexedDB, qui refuse les objets réactifs
	let importation = $state.raw<{ nom: string; apercu: Apercu } | null>(null);
	let fichier = $state<HTMLInputElement>();
	let occupe = $state(false);

	async function exporterProgression() {
		const { nom, contenu } = await exporter();
		await partagerFichier(nom, contenu);
		toast('Progression exportée', nom);
	}

	async function choisirFichier(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		(e.currentTarget as HTMLInputElement).value = '';
		if (!f) return;
		try {
			importation = { nom: f.name, apercu: lireSauvegarde(await f.text()) };
		} catch (err) {
			toast('Import impossible', (err as Error).message, 5000);
		}
	}

	async function remplacer() {
		if (!importation || occupe) return;
		occupe = true;
		try {
			await importer(importation.apercu.sauvegarde);
			await charger();
			importation = null;
			toast('Progression importée');
		} catch {
			toast('Import impossible', "Le fichier n'a pas pu être enregistré.", 5000);
		} finally {
			occupe = false;
		}
	}

	async function toutEffacer() {
		if (occupe) return;
		occupe = true;
		await reinitialiser();
		await charger();
		await goto('/bienvenue', { replaceState: true });
	}
</script>

{#snippet chevron()}<span class="chevron"><Icon nom="suivant" taille={18} /></span>{/snippet}
{#snippet interrupteur(actif: boolean)}<span class={['interrupteur', { actif }]}><span></span></span>{/snippet}

<div class="screen">
	<Header titre="Réglages" href="/profil" />
	<div class="contenu">
		<section>
			<div class="section-label">Profil</div>
			<div class="groupe">
				<button type="button" class="rang" onclick={() => (edition = true)}><span class="nom">Prénom</span><span class="valeur">{etat.profil.prenom}</span>{@render chevron()}</button>
			</div>
		</section>

		<section>
			<div class="section-label">Préférences</div>
			<div class="groupe">
				<button type="button" class="rang" role="switch" aria-checked={etat.reglages.sons} onclick={() => majReglages({ sons: !etat.reglages.sons })}><span class="nom">Sons</span>{@render interrupteur(etat.reglages.sons)}</button>
				<button type="button" class="rang" role="switch" aria-checked={etat.reglages.vibrations} onclick={() => majReglages({ vibrations: !etat.reglages.vibrations })}><span class="nom">Vibrations</span>{@render interrupteur(etat.reglages.vibrations)}</button>
			</div>
		</section>

		<section>
			<div class="section-label">Données</div>
			<div class="groupe">
				<button type="button" class="rang" onclick={exporterProgression}><span class="nom">Exporter ma progression</span>{@render chevron()}</button>
				<button type="button" class="rang" onclick={() => fichier?.click()}><span class="nom">Importer une progression</span>{@render chevron()}</button>
			</div>
			<input bind:this={fichier} type="file" accept="application/json,.json" class="visually-hidden" tabindex="-1" aria-hidden="true" onchange={choisirFichier} />
			<div class="aide">La progression est enregistrée sur cet appareil. Exportez-la pour la retrouver sur un autre téléphone.</div>
		</section>

		<section>
			<div class="section-label">À propos</div>
			<div class="groupe">
				{#if etat.majDisponible}
					<div class="rang maj" role="status"><span class="nom">Nouvelle version disponible</span><Button class="compact" onclick={mettreAJour}>Mettre à jour</Button></div>
				{/if}
				<a class="rang" href="/profil/credits"><span class="nom">Crédits et licences</span>{@render chevron()}</a>
			</div>
		</section>

		<section>
			<div class="section-label">Zone sensible</div>
			<div class="groupe">
				<button type="button" class="rang danger" onclick={() => (effacer = true)}><span class="nom">Réinitialiser la progression</span></button>
			</div>
		</section>

		<div class="version">Version {__APP_VERSION__}</div>
	</div>
</div>

{#if edition}<PrenomModal onfermer={() => (edition = false)} />{/if}

{#if effacer}
	<Modal label="Tout effacer" centre onfermer={() => (effacer = false)}>
		<span class="picto"><Icon nom="attention" taille={26} /></span>
		<h2>Tout effacer ?</h2>
		<p>Vos territoires appris, votre niveau et votre historique seront supprimés de cet appareil. C'est définitif.</p>
		<div class="boutons">
			<Button variante="danger" disabled={occupe} onclick={toutEffacer}>Tout effacer</Button>
			<Button variante="secondary" onclick={() => (effacer = false)}>Annuler</Button>
		</div>
	</Modal>
{/if}

{#if importation}
	<Modal label="Remplacer votre progression" centre onfermer={() => (importation = null)}>
		<span class="picto"><Icon nom="attention" taille={26} /></span>
		<h2>Remplacer votre progression ?</h2>
		<div class="fichier">
			<div class="nom-fichier">{importation.nom}</div>
			<div class="hint">Exporté le {importation.apercu.exporteLe.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} · {pluriel(importation.apercu.appris, 'territoire appris', 'territoires appris')}</div>
		</div>
		<p>La progression actuelle de cet appareil sera remplacée par celle du fichier.</p>
		<div class="boutons">
			<Button disabled={occupe} onclick={remplacer}>Remplacer</Button>
			<Button variante="secondary" onclick={() => (importation = null)}>Annuler</Button>
		</div>
	</Modal>
{/if}

<style>
	.contenu { padding: 0 var(--page-x) 24px; display: flex; flex-direction: column; gap: var(--sp-4); }
	.section-label { margin: 0 4px 6px; }
	.groupe { background: var(--surface); border-radius: var(--r-lg); overflow: hidden; }
	.rang { width: 100%; display: flex; align-items: center; gap: var(--sp-2); min-height: 52px; padding: 0 14px; border: 0; border-top: 1px solid var(--line); background: none; text-decoration: none; text-align: left; font-family: inherit; font-size: var(--fs-md); font-weight: 800; color: var(--ink); box-sizing: border-box; }
	.rang:first-child { border-top: 0; }
	.rang.danger { color: var(--danger); }
	.rang.maj { min-height: 60px; padding: 8px 8px 8px 14px; }
	.rang.maj :global(.compact) { padding: 0 14px; width: auto; }
	.nom { flex: 1; }
	.valeur { color: var(--muted); font-weight: 700; }
	.chevron { display: flex; color: var(--outline); }
	.interrupteur { width: 46px; height: 28px; border-radius: var(--r-pill); background: var(--neutral-strong); position: relative; flex: none; transition: background 0.15s; }
	.interrupteur span { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--surface); box-shadow: var(--shadow-knob); transition: transform 0.15s; }
	.interrupteur.actif { background: var(--accent); }
	.interrupteur.actif span { transform: translateX(18px); }
	.aide { font-size: var(--fs-sm); color: var(--muted); margin: 6px 4px 0; }
	.version { text-align: center; font-size: var(--fs-sm); color: var(--outline); font-weight: 700; }
	.picto { width: 56px; height: 56px; margin: 0 auto; border-radius: 50%; background: var(--accent-tint); color: var(--accent); display: flex; align-items: center; justify-content: center; }
	h2 { margin-top: 12px; font-size: var(--fs-xl); font-weight: 900; }
	p { margin-top: var(--sp-2); font-size: var(--fs-md); font-weight: 700; color: var(--muted); line-height: 1.4; }
	.fichier { margin-top: 12px; background: var(--field); border-radius: var(--r-md); padding: 10px 12px; text-align: left; }
	.nom-fichier { font-size: var(--fs-md); font-weight: 900; overflow-wrap: anywhere; }
	.fichier .hint { font-size: var(--fs-sm); margin-top: 2px; }
	.boutons { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }
</style>
