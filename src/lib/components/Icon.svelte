<script lang="ts" module>
	// Tracés des icônes des maquettes (grille 24 × 24, trait seul)
	const ICONES = {
		croix: { d: ['M6 6l12 12M18 6L6 18'], sw: 2.6 },
		retour: { d: ['M15 5l-7 7 7 7'], sw: 2.4 },
		suivant: { d: ['M9 5l7 7-7 7'], sw: 2.6 },
		haut: { d: ['M6 15l6-6 6 6'], sw: 2.6 },
		bas: { d: ['M6 9l6 6 6-6'], sw: 2.6 },
		coche: { d: ['M5 12l5 5L20 7'], sw: 3.4 },
		accueil: { d: ['M4 11l8-7 8 7v9h-5v-6H9v6H4z'], sw: 2.4 },
		recherche: { d: ['M20 20l-4-4'], c: [[11, 11, 7]], sw: 2.6 },
		reglages: { d: ['M4 7h10M18 7h2M4 17h4M12 17h8'], c: [[16, 7, 2], [10, 17, 2]], sw: 2.4 },
		engrenage: {
			d: ['M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
			c: [[12, 12, 3]],
			sw: 2.2
		},
		crayon: { d: ['M4 20h4L19 9l-4-4L4 16v4z'], sw: 2.4 },
		partage: { d: ['M8.6 13.5l6.8 4M15.4 6.5l-6.8 4'], c: [[18, 5, 3], [6, 12, 3], [18, 19, 3]], sw: 2.4 },
		entrainement: { d: ['M2 9l10-5 10 5-10 5z', 'M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5', 'M22 9v6'], sw: 2.2 },
		quizz: { d: ['M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V14'], c: [[12, 18, 0.8], [12, 12, 10]], sw: 2.4 },
		planisphere: { d: ['M3 12h18', 'M12 3c3 3.2 3 14.8 0 18', 'M12 3c-3 3.2-3 14.8 0 18'], c: [[12, 12, 9]], sw: 2.2 },
		carte: { d: ['M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z', 'M9 4v14M15 6v14'], sw: 2.2 },
		installer: { d: ['M6 5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z', 'M12 7v7M9 11l3 3 3-3'], sw: 2.2 },
		pleinEcran: { d: ['M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7'], sw: 2.4 },
		lienCasse: { d: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', 'M4 4l16 16'], sw: 2.2 },
		attention: { d: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'], sw: 2.4 },
		reprise: { d: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'], sw: 2.6 },
		externe: { d: ['M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'], sw: 2.4 }
	} satisfies Record<string, { d: string[]; c?: number[][]; sw: number }>;
	export type NomIcone = keyof typeof ICONES;
</script>

<script lang="ts">
	let { nom, taille = 20, epaisseur }: { nom: NomIcone; taille?: number; epaisseur?: number } = $props();
	const icone = $derived(ICONES[nom] as { d: string[]; c?: number[][]; sw: number });
</script>

<svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={epaisseur ?? icone.sw} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	{#each icone.d as d (d)}<path {d} />{/each}
	{#each icone.c ?? [] as [cx, cy, r] (`${cx}-${cy}`)}<circle {cx} {cy} {r} />{/each}
</svg>
