<script lang="ts">
	/** Couronne du profil qui a tout appris : posée sur l'avatar, et sur la médaille du niveau Max. */
	let {
		taille = 28,
		reflet
	}: {
		taille?: number;
		/**
		 * Sur un avatar : un reflet traverse d'un seul trait le rond et la couronne.
		 * `diametre` de l'avatar et `haut` de la couronne par rapport au haut de l'avatar, en px ;
		 * la couronne est centrée sur l'avatar.
		 */
		reflet?: { diametre: number; haut: number };
	} = $props();
	const id = $props.id();

	const FORME = 'M4 21 L2.5 8 L10 13.5 L16 4 L22 13.5 L29.5 8 L28 21 Z';
	/*
	 * Le reflet est une seule bande inclinée, dessinée ici et découpée par la silhouette entière
	 * (rond de l'avatar + couronne). Tout est exprimé dans le repère de la couronne (32 × 24).
	 */
	const eclat = $derived.by(() => {
		if (!reflet) return null;
		const u = 32 / taille, r = (reflet.diametre / 2) * u;
		const cy = (reflet.diametre / 2 - reflet.haut) * u; // centre du rond
		const largeur = 1.1 * r;
		// la bande part hors de la silhouette à gauche et sort à droite, inclinaison comprise
		const course = r + largeur + 0.47 * (cy + r);
		return { r, cy, largeur, de: 16 - course, a: 16 + course, milieu: cy / 2 };
	});
</script>

<!-- deux tons d'or en aplat, sans contour : la moitié gauche est plus claire -->
<svg class="couronne" width={taille} height={taille * 0.75} viewBox="0 0 32 24" aria-hidden="true">
	<path class="ombre" d={FORME} />
	<path class="clair" d="M4 21 L2.5 8 L10 13.5 L16 4 L16 21 Z" />
	{#if eclat}
		<defs>
			<!-- un masque et non une découpe : il compte le trait arrondi, donc le bord de la couronne -->
			<mask id="{id}-forme" maskUnits="userSpaceOnUse" x={16 - eclat.r - 2} y="-4" width={2 * eclat.r + 4} height={eclat.cy + eclat.r + 8}>
				<path d={FORME} fill="#fff" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" />
				<circle cx="16" cy={eclat.cy} r={eclat.r} fill="#fff" stroke="none" />
			</mask>
			<linearGradient id="{id}-eclat"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset="0.5" stop-color="#fff" stop-opacity="0.85" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
		</defs>
		<g class="silhouette" mask="url(#{id}-forme)">
			<rect class="reflet" x={-eclat.largeur / 2} y={-3 * eclat.r} width={eclat.largeur} height={6 * eclat.r} fill="url(#{id}-eclat)" style:--de="{eclat.de}px" style:--a="{eclat.a}px" style:--y="{eclat.milieu}px" />
		</g>
	{/if}
</svg>

<style>
	.couronne { display: block; overflow: visible; stroke-width: 2.5; stroke-linejoin: round; }
	.ombre { fill: var(--yellow-strong); stroke: var(--yellow-strong); }
	.clair { fill: var(--yellow); stroke: var(--yellow); }
	.silhouette { pointer-events: none; }
	.reflet { stroke: none; transform: translate(var(--de), var(--y)) rotate(25deg); animation: reflet-couronne 3.2s ease-in-out infinite; }
	@keyframes reflet-couronne { 0% { transform: translate(var(--de), var(--y)) rotate(25deg); } 40%, 100% { transform: translate(var(--a), var(--y)) rotate(25deg); } }
	@media (prefers-reduced-motion: reduce) { .reflet { animation: none; } }
</style>
