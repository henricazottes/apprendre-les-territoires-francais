<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Session from '#lib/components/Session.svelte';
	import { abandonner } from '#lib/db/partie.ts';
	import { db } from '#lib/db/schema.ts';
	import { lienDePartage } from '#lib/domain/quiz.ts';
	import type { SessionEnCours } from '#lib/domain/types.ts';

	let session = $state<SessionEnCours | null>(null);
	onMount(async () => {
		const enCours = await db.enCours.get('quizz');
		if (!enCours) await goto('/quizz', { replaceState: true });
		else session = enCours;
	});

	async function quitter() {
		const q = session?.quizz;
		await abandonner('quizz');
		// la personne invitée retrouve l'écran du défi ; les autres, l'accueil
		await goto(q?.invite ? lienDePartage('', q.code, q.de) : '/');
	}
</script>

{#if session}
	<Session {session} onquitter={quitter} onfin={(t) => goto(`/quizz/fin?s=${t.id}`, { replaceState: true })} />
{/if}
