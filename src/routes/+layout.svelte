<script lang="ts">
	import '@fontsource/nunito/latin-400.css';
	import '@fontsource/nunito/latin-600.css';
	import '@fontsource/nunito/latin-700.css';
	import '@fontsource/nunito/latin-800.css';
	import '@fontsource/nunito/latin-900.css';
	import '#lib/theme.css';
	import '#lib/app.css';
	import { onMount, type Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { pwaInfo } from 'virtual:pwa-info';
	import Toast from '#lib/components/Toast.svelte';
	import Splash from '#lib/components/Splash.svelte';
	import { brancherMiseAJour, charger, ecouterInstallation, etat } from '#lib/etat.svelte.ts';

	let { children } = $props();

	// Écrans ouverts sans onboarding : l'accueil par un lien de quizz, et la partie qui suit
	const libre = (chemin: string) => chemin.startsWith('/bienvenue') || chemin.startsWith('/q/') || chemin.startsWith('/quizz/session') || chemin.startsWith('/quizz/fin');
	const quizz = $derived(page.url.pathname.startsWith('/quizz') || page.url.pathname.startsWith('/q/'));

	onMount(async () => {
		ecouterInstallation();
		await charger();
		if (pwaInfo) {
			const { registerSW } = await import('virtual:pwa-register');
			const appliquer = registerSW({
				immediate: true,
				onNeedRefresh() {
					etat.majDisponible = true;
				}
			});
			brancherMiseAJour(appliquer);
		}
	});

	$effect(() => {
		if (etat.pret && !etat.profil.onboardingTermine && !libre(page.url.pathname)) {
			void goto('/bienvenue', { replaceState: true });
		}
	});

	const pret = $derived(etat.pret && (etat.profil.onboardingTermine || libre(page.url.pathname)));

	/*
	 * L'accueil et l'Explorer partagent une carte, longue à préparer. Elle est créée à la première
	 * visite puis gardée ici, masquée sur les autres pages : au retour, elle est déjà là.
	 * Chargée à part, pour ne pas alourdir les pages qui n'en ont pas besoin (lien de quizz).
	 */
	const surCarte = $derived(page.route.id === '/' || page.route.id === '/explorer');
	let Explorateur = $state<Component<{ accueil?: boolean; visible?: boolean }>>();
	// masqué, l'écran garde son dernier état (accueil ou Explorer) : rien ne se remonte au retour
	let derniere = '/';
	const routeCarte = $derived(surCarte ? (derniere = page.route.id ?? '/') : derniere);
	$effect(() => {
		if (pret && surCarte && !Explorateur) void import('#lib/components/Explorateur.svelte').then((m) => (Explorateur = m.default));
	});
</script>

<svelte:head>
	{#if pwaInfo}{@html pwaInfo.webManifest.linkTag}{/if}
</svelte:head>

<div class={['racine', { 'theme-quizz': quizz }]}>
	{#if pret}
		{#if Explorateur}<Explorateur accueil={routeCarte === '/'} visible={surCarte} />{/if}
		{@render children()}
	{:else}
		<Splash />
	{/if}
	<Toast />
</div>

<style>
	.racine { display: contents; }
</style>
