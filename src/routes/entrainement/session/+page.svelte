<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Session from '#lib/components/Session.svelte';
	import { db } from '#lib/db/schema.ts';
	import type { SessionEnCours } from '#lib/domain/types.ts';
	import { charger } from '#lib/etat.svelte.ts';

	let session = $state<SessionEnCours | null>(null);
	onMount(async () => {
		const enCours = await db.enCours.get('entrainement');
		if (!enCours) await goto('/entrainement', { replaceState: true });
		else session = enCours;
	});
</script>

{#if session}
	<Session
		{session}
		onquitter={() => goto('/')}
		onfin={async (t) => {
			await charger();
			await goto(`/entrainement/resultats?s=${t.id}`, { replaceState: true });
		}}
	/>
{/if}
