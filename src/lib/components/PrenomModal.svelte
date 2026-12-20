<script lang="ts">
	import { etat, majProfil } from '#lib/etat.svelte.ts';
	import Button from './Button.svelte';
	import Modal from './Modal.svelte';

	let { onfermer }: { onfermer: () => void } = $props();
	// svelte-ignore state_referenced_locally
	let prenom = $state(etat.profil.prenom);

	async function enregistrer() {
		if (!prenom.trim()) return;
		await majProfil({ prenom: prenom.trim() });
		onfermer();
	}
</script>

<Modal label="Modifier le prénom" {onfermer}>
	<form onsubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
		<label for="prenom">Votre prénom</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input id="prenom" class="input" bind:value={prenom} maxlength="30" autocomplete="given-name" autocapitalize="words" autofocus />
		<Button type="submit" disabled={!prenom.trim()}>Enregistrer</Button>
		<Button variante="secondary" onclick={onfermer}>Annuler</Button>
	</form>
</Modal>

<style>
	form { display: flex; flex-direction: column; gap: var(--sp-3); }
	label { font-size: var(--fs-xl); font-weight: 900; text-align: center; }
	.input { width: 100%; }
</style>
