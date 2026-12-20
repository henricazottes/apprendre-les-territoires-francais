<script lang="ts">
	import '@fontsource/nunito/latin-400.css';
	import '@fontsource/nunito/latin-600.css';
	import '@fontsource/nunito/latin-700.css';
	import '@fontsource/nunito/latin-800.css';
	import '@fontsource/nunito/latin-900.css';
	import '#lib/theme.css';
	import '#lib/app.css';
	import { onMount } from 'svelte';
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
</script>

<svelte:head>
	{#if pwaInfo}{@html pwaInfo.webManifest.linkTag}{/if}
</svelte:head>

<div class={['racine', { 'theme-quizz': quizz }]}>
	{#if pret}
		{@render children()}
	{:else}
		<Splash />
	{/if}
	<Toast />
</div>

<style>
	.racine { display: contents; }
</style>
