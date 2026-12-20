<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, onfermer, children, centre = false }: { label: string; onfermer?: () => void; children: Snippet; centre?: boolean } = $props();

	function touche(e: KeyboardEvent) {
		if (e.key === 'Escape') onfermer?.();
	}
</script>

<svelte:window onkeydown={touche} />

<div class="couche">
	<div class="scrim" onclick={onfermer} aria-hidden="true"></div>
	<div class={['modal', { centre }]} role="dialog" aria-modal="true" aria-label={label}>
		{@render children()}
	</div>
</div>

<style>
	.centre { text-align: center; }
</style>
