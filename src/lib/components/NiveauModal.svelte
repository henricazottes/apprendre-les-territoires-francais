<script lang="ts">
	/**
	 * Popup du niveau : celle d'un niveau gagné (résultats) ou du niveau en cours (profil).
	 * Les 107 territoires appris, c'est le niveau Max : médaille d'or couronnée, rayons, confettis.
	 */
	import { TOTAL, niveau } from '#lib/domain/levels.ts';
	import Button from './Button.svelte';
	import Couronne from './Couronne.svelte';
	import Modal from './Modal.svelte';

	let {
		appris,
		complete = appris >= TOTAL,
		annonce = false,
		onfermer
	}: {
		appris: number;
		/** La popup de la France complète ; à défaut, celle du niveau (le 10 au plus) */
		complete?: boolean;
		/** Le niveau vient d'être gagné : « Niveau 3 atteint ! » */
		annonce?: boolean;
		onfermer: () => void;
	} = $props();

	const niv = $derived(niveau(complete ? TOTAL : Math.min(appris, TOTAL - 1)));

	// France complète : une pluie de confettis, tirée une fois
	const TEINTES = ['var(--yellow)', 'var(--yellow-strong)', 'var(--accent)', 'var(--teal)', 'var(--ocean)', 'var(--white)'];
	const confettis = Array.from({ length: 70 }, (_, i) => ({
		gauche: Math.random() * 100,
		retard: Math.random() * 1.6,
		duree: 2.6 + Math.random() * 2.2,
		derive: (Math.random() - 0.5) * 160,
		tours: 2 + Math.random() * 4,
		taille: 7 + Math.random() * 7,
		teinte: TEINTES[i % TEINTES.length],
		rond: i % 4 === 0
	}));

</script>

{#if complete}
	<Modal label="France complète" centre {onfermer}>
		<div class="fete max">
			<div class="trophee">
				<i class="rayons" aria-hidden="true"></i>
				<i class="halo" aria-hidden="true"></i>
				<div class="medaille or"><span class="niv">NIV.</span><span class="chiffre">MAX</span></div>
				<span class="couronne"><Couronne taille={76} /></span>
				{#each [0, 1, 2, 3, 4] as e (e)}<i class="etincelle e{e}" aria-hidden="true">✦</i>{/each}
			</div>
			<h2 class="titre">France complète</h2>
			<p class="texte">Vous avez appris les {TOTAL} territoires français.</p>
			<p class="texte rang">Vous êtes maintenant : <strong>{niv.titre} !</strong></p>
			<p class="mention">La couronne est à vous, elle orne désormais votre profil.</p>
			<Button onclick={onfermer}>{annonce ? 'Continuer' : 'Fermer'}</Button>
		</div>
	</Modal>
	<div class="confettis" aria-hidden="true">
		{#each confettis as c, i (i)}
			<i class={{ rond: c.rond }} style:left="{c.gauche}%" style:width="{c.taille}px" style:height="{c.rond ? c.taille : c.taille * 0.45}px" style:background={c.teinte} style:animation-delay="{c.retard}s" style:animation-duration="{c.duree}s" style:--derive="{c.derive}px" style:--tours="{c.tours}turn"></i>
		{/each}
	</div>
{:else}
	<Modal label={annonce ? 'Nouveau niveau' : 'Mon niveau'} centre {onfermer}>
		<div class="fete">
			<div class="medaille"><span class="niv">NIV.</span><span class="chiffre">{niv.niveau}</span></div>
			<h2 class="titre">{annonce ? `Niveau ${niv.niveau} atteint !` : niv.niveau ? `Niveau ${niv.niveau}` : niv.titre}</h2>
			{#if annonce}
				<p class="texte">Vous êtes maintenant <strong>{niv.titre}</strong>.</p>
			{:else if niv.niveau}
				<p class="texte">Vous êtes <strong>{niv.titre}</strong>.</p>
			{/if}
			<p class="mention">{appris} / {TOTAL} territoires appris</p>
			<Button onclick={onfermer}>{annonce ? 'Continuer' : 'Fermer'}</Button>
		</div>
	</Modal>
{/if}

<style>
	.fete { display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); }
	.fete :global(.btn) { align-self: stretch; margin-top: var(--sp-3); }
	.medaille { width: 96px; height: 96px; flex: none; margin-bottom: var(--sp-2); border-radius: 50%; background: var(--teal); color: var(--white); display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; animation: pop 0.45s ease-out; }
	.niv { font-size: var(--fs-sm); font-weight: 800; }
	.chiffre { font-size: var(--fs-hero); font-weight: 900; }
	.titre { font-size: var(--fs-xl); font-weight: 900; }
	.texte { font-size: var(--fs-md); font-weight: 700; }
	.mention { font-size: var(--fs-sm); font-weight: 700; color: var(--muted); }

	/* France complète : médaille d'or couronnée, rayons qui tournent, étincelles, confettis */
	.trophee { position: relative; width: 190px; height: 190px; display: flex; align-items: center; justify-content: center; margin: 18px 0 var(--sp-2); }
	.rayons { position: absolute; inset: -40px; border-radius: 50%; background: repeating-conic-gradient(from 0deg, var(--yellow-tint) 0deg 12deg, transparent 12deg 30deg); mask-image: radial-gradient(closest-side, #000 35%, transparent 100%); animation: tourne 14s linear infinite, pop 0.7s ease-out; }
	.halo { position: absolute; inset: 22px; border-radius: 50%; background: radial-gradient(closest-side, var(--yellow-line), transparent); animation: pulse 2.2s ease-in-out infinite; }
	.medaille.or { position: relative; width: 132px; height: 132px; margin: 0; background: radial-gradient(circle at 32% 26%, #FFF3C4, var(--yellow) 42%, var(--yellow-strong) 78%); color: var(--ink); border: 5px solid var(--white); box-shadow: 0 0 0 4px var(--yellow-strong), 0 10px 26px rgb(176 125 0 / 0.45); overflow: hidden; animation: tombe 0.75s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
	.medaille.or::after { content: ''; position: absolute; inset: 0; background: linear-gradient(115deg, transparent 38%, rgb(255 255 255 / 0.85) 50%, transparent 62%); transform: translateX(-120%); animation: reflet 2.8s ease-in-out 0.9s infinite; }
	.medaille.or .niv { font-size: var(--fs-sm); letter-spacing: 0.1em; }
	.medaille.or .chiffre { font-size: 40px; }
	.trophee .couronne { position: absolute; left: 50%; top: -12px; animation: couronne 0.9s cubic-bezier(0.2, 1.6, 0.4, 1) 0.55s both; }
	.etincelle { position: absolute; font-style: normal; color: var(--yellow-strong); font-size: 20px; animation: scintille 1.8s ease-in-out infinite; }
	.e0 { left: 6px; top: 34px; }
	.e1 { right: 4px; top: 52px; animation-delay: 0.5s; font-size: 26px; }
	.e2 { left: 22px; bottom: 20px; animation-delay: 0.9s; font-size: 15px; }
	.e3 { right: 24px; bottom: 12px; animation-delay: 0.3s; }
	.e4 { left: 50%; bottom: -8px; animation-delay: 1.2s; font-size: 14px; color: var(--accent); }
	.rang strong { color: var(--yellow-ink); font-weight: 900; }
	.max .titre { font-size: var(--fs-xxl); animation: pop 0.5s ease-out 0.35s both; }
	.max .texte, .max .mention { animation: apparition 0.4s ease-out 0.7s both; }
	.confettis { position: fixed; inset: 0; z-index: 40; pointer-events: none; overflow: hidden; }
	.confettis i { position: absolute; top: -24px; border-radius: 2px; opacity: 0; animation-name: chute; animation-timing-function: cubic-bezier(0.3, 0.2, 0.6, 1); animation-iteration-count: 3; }
	.confettis i.rond { border-radius: 50%; }
	@keyframes tourne { to { rotate: 1turn; } }
	@keyframes pulse { 0%, 100% { transform: scale(0.9); opacity: 0.6; } 50% { transform: scale(1.15); opacity: 1; } }
	@keyframes tombe { from { transform: translateY(-70px) scale(0.3) rotate(-25deg); opacity: 0; } to { transform: none; opacity: 1; } }
	@keyframes reflet { 0% { transform: translateX(-120%); } 45%, 100% { transform: translateX(120%); } }
	@keyframes couronne { from { transform: translate(-50%, -90px) rotate(-30deg); opacity: 0; } to { transform: translate(-50%, 0); opacity: 1; } }
	@keyframes scintille { 0%, 100% { transform: scale(0.3) rotate(0deg); opacity: 0; } 50% { transform: scale(1) rotate(40deg); opacity: 1; } }
	@keyframes chute { 0% { transform: translate(0, 0) rotate(0); opacity: 1; } 85% { opacity: 1; } 100% { transform: translate(var(--derive), 108dvh) rotate(var(--tours)); opacity: 0; } }
	@media (prefers-reduced-motion: reduce) {
		.confettis { display: none; }
		.rayons, .halo, .medaille.or, .medaille.or::after, .trophee .couronne, .etincelle, .max .titre, .max .texte, .max .mention { animation: none; }
		.trophee .couronne { transform: translate(-50%, 0); }
	}
</style>
