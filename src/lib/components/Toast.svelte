<script lang="ts">
	import { etat } from '#lib/etat.svelte.ts';
	import Icon from './Icon.svelte';
</script>

{#if etat.toast}
	<div class="zone">
		<div class="toast" role="status">
			<span class="rond"><Icon nom="coche" taille={16} /></span>
			<div class="texte">
				<div>{etat.toast.texte}</div>
				{#if etat.toast.detail}<div class="detail">{etat.toast.detail}</div>{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.zone { position: fixed; left: 0; right: 0; bottom: calc(24px + env(safe-area-inset-bottom)); z-index: 40; display: flex; justify-content: center; padding: 0 var(--page-x); pointer-events: none; }
	.toast { width: 100%; max-width: 448px; animation: apparition 0.2s ease-out; }
	.rond { width: 28px; height: 28px; flex: none; border-radius: 50%; background: var(--teal); color: var(--white); display: flex; align-items: center; justify-content: center; }
	.texte { flex: 1; min-width: 0; }
	.detail { font-size: var(--fs-xs); font-weight: 700; opacity: 0.75; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
