<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Button from '#lib/components/Button.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Ronde from '#lib/components/Ronde.svelte';
	import Splash from '#lib/components/Splash.svelte';
	import { estInstallee, etat, majProfil, proposerInstallation } from '#lib/etat.svelte.ts';

	// -1 : écran d'accueil avec « Démarrer », puis prénom, modes, installation
	let etape = $state(-1);
	let prenom = $state('');
	onMount(() => {
		prenom = etat.profil.prenom;
	});
	const pret = $derived(prenom.trim().length > 0);

	async function versModes() {
		if (!pret) return;
		await majProfil({ prenom: prenom.trim() });
		etape = 1;
	}

	async function terminer(installer: boolean) {
		if (installer) await proposerInstallation();
		// la progression doit survivre au ménage du navigateur ; le résultat n'est pas affiché
		try {
			await navigator.storage?.persist?.();
		} catch {
			/* non pris en charge */
		}
		await majProfil({ onboardingTermine: true });
		await goto('/', { replaceState: true });
	}

	function apresModes() {
		// l'écran d'installation n'a de sens que dans le navigateur
		if (estInstallee()) void terminer(false);
		else etape = 2;
	}
</script>

{#snippet points(actif: number)}
	<div class="points" aria-hidden="true">
		{#each [0, 1, 2] as i (i)}<span class={{ actif: i === actif }}></span>{/each}
	</div>
{/snippet}

{#if etape === -1}
	<Splash ondemarrer={() => (etape = 0)} />
{:else}
<div class="screen is-fixe">
	{#if etape === 0}
		<form class="page" style:padding-top="70px" onsubmit={(e) => { e.preventDefault(); void versModes(); }}>
			<div class="logo"><Ronde taille={120} /></div>
			<div class="centre">
				<h1>Bienvenue !</h1>
				<div class="sous-titre">Apprenez les territoires français à votre rythme.</div>
			</div>
			<label class="champ">
				<span class="question">Comment vous appelez-vous ?</span>
				<input class="input" bind:value={prenom} autocomplete="given-name" autocapitalize="words" maxlength="30" enterkeyhint="next" />
				<span class="aide">Votre prénom s'affiche sur votre profil et dans les quizz que vous partagez.</span>
			</label>
			<div class="bas">
				{@render points(0)}
				<Button type="submit" disabled={!pret}>Continuer</Button>
			</div>
		</form>
	{:else if etape === 1}
		<div class="page">
			<div class="centre" style:margin-bottom="8px">
				<h1>Enchantée, {etat.profil.prenom} !</h1>
				<div class="sous-titre">Trois façons d'apprendre :</div>
			</div>
			<div class="mode"><span class="picto explorer"><Icon nom="carte" taille={26} /></span><div><div class="nom">Explorer</div><div class="texte">Parcourez la carte librement : numéros, noms et préfectures.</div></div></div>
			<div class="mode"><span class="picto entrainement"><Icon nom="entrainement" taille={26} /></span><div><div class="nom">Entraînement</div><div class="texte">Des sessions courtes qui reviennent sur ce que vous oubliez, région après région.</div></div></div>
			<div class="mode"><span class="picto quizz"><Icon nom="quizz" taille={26} /></span><div><div class="nom">Quizz</div><div class="texte">Un défi sur les territoires de votre choix, à partager avec vos proches.</div></div></div>
			<div class="bas">
				{@render points(1)}
				<Button onclick={apresModes}>Continuer</Button>
			</div>
		</div>
	{:else}
		<div class="page serree">
			<div class="centre">
				<span class="picto-install"><Icon nom="installer" taille={34} /></span>
				<h1 style:margin-top="16px" style:line-height="1.15">Installez l'app sur votre téléphone</h1>
				<div class="sous-titre" style:line-height="1.4">Elle marche ensuite sans connexion, et votre progression reste en sécurité sur cet appareil.</div>
			</div>
			<section class="card etapes">
				<h2 class="card-title">Sur iPhone (Safari)</h2>
				<div class="etape"><span>1</span><p>Touchez le bouton <b>Partager</b> en bas de l'écran</p></div>
				<div class="etape"><span>2</span><p>Choisissez <b>Sur l'écran d'accueil</b></p></div>
			</section>
			<section class="card etapes">
				<h2 class="card-title">Sur Android (Chrome)</h2>
				<div class="etape"><span>1</span><p>Ouvrez le menu <b>⋮</b> en haut à droite</p></div>
				<div class="etape"><span>2</span><p>Choisissez <b>Installer l'application</b></p></div>
			</section>
			<div class="hint note">Sans installation, certains navigateurs effacent les données d'un site après quelques jours sans visite.</div>
			<div class="bas">
				{@render points(2)}
				<Button onclick={() => terminer(true)}>C'est parti !</Button>
				<Button variante="link" onclick={() => terminer(false)}>Plus tard</Button>
			</div>
		</div>
	{/if}
</div>
{/if}

<style>
	.page { flex: 1; padding: 60px 20px 24px; display: flex; flex-direction: column; gap: var(--sp-4); overflow-y: auto; }
	.page.serree { padding-left: var(--page-x); padding-right: var(--page-x); }
	.logo { margin: 0 auto; }
	.centre { text-align: center; }
	h1 { font-size: var(--fs-xxl); font-weight: 900; }
	.sous-titre { font-size: var(--fs-md); color: var(--muted); font-weight: 700; margin-top: 6px; }
	.champ { display: flex; flex-direction: column; gap: var(--sp-2); margin-top: 18px; }
	.question { font-size: var(--fs-md); font-weight: 900; }
	.aide { font-size: var(--fs-sm); color: var(--muted); }
	.input { width: 100%; }
	.bas { margin-top: auto; display: flex; flex-direction: column; gap: var(--sp-4); }
	.points { display: flex; justify-content: center; gap: var(--sp-2); }
	.points span { width: 8px; height: 8px; border-radius: var(--r-pill); background: var(--neutral); }
	.points span.actif { width: 22px; background: var(--accent); }
	.mode { display: flex; gap: var(--sp-4); align-items: center; background: var(--surface); border-radius: var(--r-lg); padding: 14px; }
	.picto { width: 52px; height: 52px; flex: none; border-radius: var(--r-md); display: flex; align-items: center; justify-content: center; }
	.picto.explorer { background: var(--sea); color: var(--ocean); }
	.picto.entrainement { background: var(--accent-tint); color: var(--accent); }
	.picto.quizz { background: var(--yellow-tint); color: var(--yellow-ink); }
	.nom { font-size: var(--fs-lg); font-weight: 900; }
	.texte { font-size: var(--fs-sm); color: var(--muted); font-weight: 700; line-height: 1.35; margin-top: 2px; }
	.picto-install { width: 72px; height: 72px; margin: 0 auto; border-radius: var(--r-lg); background: var(--surface); display: flex; align-items: center; justify-content: center; color: var(--accent); }
	.etapes { display: flex; flex-direction: column; gap: var(--sp-3); }
	.etape { display: flex; gap: var(--sp-3); align-items: flex-start; }
	.etape span { width: 24px; height: 24px; flex: none; border-radius: 50%; background: var(--accent-tint); color: var(--accent-strong); display: flex; align-items: center; justify-content: center; font-size: var(--fs-sm); font-weight: 900; }
	.etape p { font-size: var(--fs-md); font-weight: 700; line-height: 1.4; }
	.note { font-size: var(--fs-sm); line-height: 1.4; padding: 0 4px; }
</style>
