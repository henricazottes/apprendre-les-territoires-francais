<script lang="ts">
	/**
	 * Écran de question et sa correction, partagé par l'Entraînement et le Quizz (4a à 4f, 8a à 8f).
	 * Les réponses d'un territoire se donnent l'une après l'autre ; « Valider » les note toutes.
	 */
	import { tick } from 'svelte';
	import { HEXAGONE, PETITE_COURONNE, TRACES, deTerritoire, estOutreMer, libelleType, territoire, unionBBox, valeur, type BBox } from '#lib/data/index.ts';
	import { ecranSuivant, terminer, validerEcran } from '#lib/db/partie.ts';
	import { db } from '#lib/db/schema.ts';
	import { totalPoints, rangQuestion } from '#lib/domain/session.ts';
	import type { Caracteristique, Demande, ReponseDonnee, SessionEnCours, SessionTerminee, TypeCarac } from '#lib/domain/types.ts';
	import { etat } from '#lib/etat.svelte.ts';
	import { retour } from '#lib/retour.ts';
	import Button from './Button.svelte';
	import IconButton from './IconButton.svelte';
	import MapGL from './MapGL.svelte';
	import MapView from './MapView.svelte';
	import Modal from './Modal.svelte';
	import Ronde from './Ronde.svelte';
	import StatusInfo from './StatusInfo.svelte';
	import TerritoryTile from './TerritoryTile.svelte';

	let { session: initiale, onfin, onquitter }: { session: SessionEnCours; onfin: (t: SessionTerminee) => void; onquitter: () => void } = $props();

	// copie de travail : la base reçoit chaque écran validé
	// svelte-ignore state_referenced_locally
	const session = $state<SessionEnCours>(JSON.parse(JSON.stringify(initiale)));
	const quizz = session.cle === 'quizz';
	const total = totalPoints(session.ecrans);

	const ecran = $derived(session.ecrans[session.position]);
	const t = $derived(territoire(ecran.code));
	const dernier = $derived(session.position === session.ecrans.length - 1);

	let saisies = $state<(string | null)[]>([]);
	let brouillon = $state('');
	let actif = $state(0);
	let notes = $state<ReponseDonnee[] | null>(null);
	let reveles = $state(0);
	let popup = $state<'quitter' | 'sansReponse' | null>(null);
	/** Carte en grand : celle de la réponse à placer, ou celle de l'indice (où se trouve le territoire) */
	let pleinEcran = $state<'reponse' | 'indice' | null>(null);
	let chargement = $state(false);
	let occupe = $state(false);
	let statut = $state<Caracteristique | undefined>(undefined);
	let carte = $state<MapGL>();
	let grande = $state<MapGL>();
	let champ = $state<HTMLInputElement>();

	// Mise en place d'un écran (et reprise d'un écran déjà validé avant fermeture)
	function preparer() {
		const courant = session.ecrans[session.position];
		const deja = session.reponses[session.position];
		saisies = courant.demandes.map(() => null);
		brouillon = '';
		actif = 0;
		notes = deja ? deja : null;
		reveles = deja ? deja.length : 0;
		statut = undefined;
		if (!quizz) {
			// la pastille reflète la caractéristique demandée (la première de l'écran)
			const position = session.position;
			void db.caracteristiques.get([courant.code, courant.demandes[0].type]).then((c) => {
				if (session.position === position) statut = c;
			});
		}
	}
	preparer();

	const rang = $derived(Math.min(total, rangQuestion(session.ecrans, session.position) + (notes ? ecran.demandes.length - 1 : actif)));
	const avancement = $derived((rangQuestion(session.ecrans, session.position) - 1 + (notes ? reveles : 0)) / total);

	// ---------- Libellés ----------
	const question = (type: TypeCarac) =>
		type === 'numero' ? 'Quel est son numéro ?' : type === 'nom' ? 'Quel est son nom ?' : type === 'lieu' ? 'Où est-il ?' : libelleType('chefLieu', ecran.code) === 'Chef-lieu' ? 'Quel est son chef-lieu ?' : 'Quelle est sa préfecture ?';
	const aVenir = (d: Demande) => `${libelleType(d.type, ecran.code)} : ${d.mode === 'carte' ? 'à placer sur la carte' : d.mode === 'saisie' ? 'à saisir' : 'à choisir'}`;
	const retenue = (d: Demande, v: string) => (d.mode === 'qcm' ? valeur(v, d.type) : d.mode === 'carte' ? 'Placé sur la carte' : v);

	/** « Vous avez choisi Tours : c'est la préfecture de l'Indre-et-Loire (37). » */
	function explication(type: TypeCarac, choisi: string): string {
		const autre = territoire(choisi);
		if (type === 'chefLieu') return `c'est ${autre.libelleChefLieu === 'Chef-lieu' ? 'le chef-lieu' : 'la préfecture'} ${deTerritoire(choisi)} (${choisi}).`;
		if (type === 'numero') return `c'est le numéro ${deTerritoire(choisi)}.`;
		return `c'est le ${choisi}, ${autre.libelleChefLieu.toLowerCase()} ${autre.chefLieu}.`;
	}

	// ---------- Réponses ----------
	function suivante() {
		const i = saisies.findIndex((s, k) => s === null && k !== actif && k > actif);
		const j = i >= 0 ? i : saisies.findIndex((s) => s === null);
		if (j >= 0) activer(j);
	}
	function activer(i: number) {
		if (notes) return;
		retenirBrouillon();
		actif = i;
		const d = ecran.demandes[i];
		brouillon = d.mode === 'saisie' ? (saisies[i] ?? '') : '';
		if (d.mode === 'saisie') void tick().then(() => champ?.focus());
	}
	function choisir(i: number, v: string) {
		saisies[i] = v;
		suivante();
	}
	function retenirBrouillon() {
		const d = ecran.demandes[actif];
		if (d?.mode !== 'saisie') return;
		saisies[actif] = brouillon.trim() ? brouillon.trim() : null;
	}
	/** Touche « OK » du clavier : la réponse est retenue et la question suivante s'ouvre */
	function validerSaisie() {
		retenirBrouillon();
		if (saisies[actif] === null) return;
		const avant = actif;
		suivante();
		// plus rien à saisir (ou la suivante n'est pas une saisie) : le clavier se range
		if (actif === avant || ecran.demandes[actif].mode !== 'saisie') champ?.blur();
	}

	async function valider(force = false) {
		if (occupe) return;
		retenirBrouillon();
		if (!force && saisies.some((s) => s == null)) {
			popup = 'sansReponse';
			return;
		}
		popup = null;
		pleinEcran = null;
		occupe = true;
		try {
			const resultat = await validerEcran(session, $state.snapshot(saisies));
			notes = resultat;
			reveles = 0;
			await reveler();
		} finally {
			occupe = false;
		}
	}

	// La correction arrive question après question, jamais d'un bloc
	async function reveler() {
		if (!notes) return;
		for (let i = 0; i < notes.length; i++) {
			if (i > 0) await new Promise((r) => setTimeout(r, 650));
			reveles = i + 1;
			retour(notes[i].juste, etat.reglages);
		}
	}

	async function continuer() {
		if (occupe) return;
		occupe = true;
		try {
			if (!dernier) {
				// la position change tout de suite, l'enregistrement suit : l'écran est remis à zéro dans le
				// même instant, sinon la correction s'afficherait un court moment sur la question suivante
				const enregistree = ecranSuivant(session);
				preparer();
				window.scrollTo({ top: 0 });
				await enregistree;
				return;
			}
			chargement = true;
			const [terminee] = await Promise.all([terminer($state.snapshot(session) as SessionEnCours), new Promise((r) => setTimeout(r, 1800))]);
			onfin(terminee);
		} finally {
			occupe = false;
		}
	}

	// ---------- Cartes ----------
	const enJeuHexagone = $derived(session.enJeu.filter((c) => !estOutreMer(c)));
	const enJeuOM = $derived(session.enJeu.filter(estOutreMer));
	const cadreJeu = $derived(enJeuHexagone.length ? unionBBox(enJeuHexagone) : undefined);

	// Les territoires en jeu sont gris ; le reste de la France est blanc, avec ses limites de département
	const fondCarte = (code: string) => (enJeuHexagone.includes(code) ? 'var(--map-land)' : 'var(--map-land-out)');
	const couleurQuestion = (i: number) => (code: string) => (saisies[i] === code ? 'var(--accent)' : fondCarte(code));
	const couleurCorrection = (n: ReponseDonnee) => (code: string) => (code === ecran.code ? 'var(--ok)' : !n.juste && n.valeur === code ? 'var(--ko)' : fondCarte(code));
	const couleurIndice = (code: string) => (code === ecran.code ? 'var(--accent)' : estOutreMer(code) ? 'var(--ocean)' : 'var(--map-land)');
	const SANS_ETIQUETTE = { numero: false, nom: false, chefLieu: false };
	/** Le territoire de l'indice et ses alentours */
	const cadreIndice = $derived.by((): BBox => {
		const [x0, y0, x1, y1] = unionBBox(PETITE_COURONNE.includes(ecran.code) ? PETITE_COURONNE : [ecran.code]);
		const mx = x1 - x0, my = y1 - y0;
		return [x0 - mx, y0 - my, x1 + mx, y1 + my];
	});
	const bandeauOM = (n: ReponseDonnee, code: string) => (code === ecran.code ? 'ok' : !n.juste && n.valeur === code ? 'ko' : 'neutre');
</script>

{#snippet rond(signe: string, classe: string)}
	<span class="rond {classe}">{signe}</span>
{/snippet}

{#snippet zoneCarte(i: number, n: ReponseDonnee | null, hauteur: string)}
	{#if enJeuHexagone.length}
		<div class="cadre-carte" style:height={hauteur} data-choisi={n ? undefined : (saisies[i] ?? '')}>
			<MapGL
				bind:this={carte}
				anonyme
				calques={SANS_ETIQUETTE}
				cadre={cadreJeu}
				marge={0.1}
				couleur={n ? couleurCorrection(n) : couleurQuestion(i)}
				surlignes={!n && saisies[i] && !estOutreMer(saisies[i]!) ? [{ code: saisies[i]!, trait: 'var(--accent-strong)' }] : []}
				cliquables={n ? [] : enJeuHexagone}
				tailleMin={24}
				label={n ? 'Carte de correction : le bon territoire est en vert' : 'Carte sans information : touchez un territoire'}
				onchoix={(code) => (saisies[i] = code)}
			/>
			<div class="zoom">
				<IconButton taille="sm" label="Zoomer" onclick={() => carte?.zoomer(1.6)}>+</IconButton>
				<IconButton taille="sm" label="Dézoomer" onclick={() => carte?.zoomer(1 / 1.6)}>−</IconButton>
			</div>
			<IconButton class="plein" taille="sm" icone="pleinEcran" label={n ? 'Plein écran' : 'Ouvrir la carte en plein écran'} onclick={() => (pleinEcran = 'reponse')} />
		</div>
	{/if}
	{#if enJeuOM.length}
		<div class={['tuiles-om', { seules: !enJeuHexagone.length }]}>
			{#each enJeuOM as code, k (code)}
				{#if n}
					<TerritoryTile {code} anonyme bandeau={bandeauOM(n, code)} couleur={() => 'var(--ocean)'} />
				{:else}
					<TerritoryTile {code} anonyme etiquette="Territoire d'outre-mer {k + 1}" bandeau={saisies[i] === code ? 'accent' : 'neutre'} couleur={() => (saisies[i] === code ? 'var(--accent)' : 'var(--ocean)')} presse={saisies[i] === code} onclick={() => (saisies[i] = code)} />
				{/if}
			{/each}
		</div>
	{/if}
{/snippet}

{#if chargement}
	<div class="screen is-fixe chargement">
		<Ronde taille={300} />
		<h1>On fait les comptes…</h1>
		<div class="jauge"><div></div></div>
	</div>
{:else}
	<div class="screen session">
		<header>
			<IconButton icone="croix" label="Quitter la partie" onclick={() => (popup = 'quitter')} />
			<div class="progression" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={rang} aria-label="Avancement de la partie"><div style:width="{Math.max(4, avancement * 100)}%"></div></div>
			<span class="compteur">{rang}/{total}</span>
		</header>

		<div class={['indice', { lieu: ecran.indice === 'lieu' }]}>
			{#if !quizz && statut && !notes}
				{#key session.position}<StatusInfo statut={statut.statut} type={ecran.demandes[0].type} libelle={libelleType(ecran.demandes[0].type, ecran.code)} />{/key}
			{/if}
			<div class="type">{libelleType(ecran.indice, ecran.code)}</div>
			{#if ecran.indice === 'lieu'}
				<div class="formes">
					<div class="forme" role="img" aria-label="Forme du territoire à trouver">
						<svg viewBox="{TRACES.territoires[ecran.code].bb[0]} {TRACES.territoires[ecran.code].bb[1]} {TRACES.territoires[ecran.code].bb[2] - TRACES.territoires[ecran.code].bb[0]} {TRACES.territoires[ecran.code].bb[3] - TRACES.territoires[ecran.code].bb[1]}"><path d={TRACES.territoires[ecran.code].d} /></svg>
					</div>
					<div class="position">
						<IconButton class="agrandir" taille="sm" icone="pleinEcran" label="Agrandir la carte" onclick={() => (pleinEcran = 'indice')} />
						{#if estOutreMer(ecran.code)}
							<MapView fond codes={[ecran.code]} cadre={TRACES.monde} marge={0} couleur={() => 'var(--accent)'} cercles={[ecran.code]} label="Position du territoire sur le globe" />
						{:else}
							<MapView codes={HEXAGONE} marge={0.04} couleur={(c) => (c === ecran.code ? 'var(--accent)' : 'var(--map-land)')} surlignes={[{ code: ecran.code, trait: 'var(--accent-strong)' }]} label="Position du département sur la carte de France" />
						{/if}
					</div>
				</div>
			{:else}
				<div class={['valeur', { grande: ecran.indice === 'numero' }]}>{valeur(ecran.code, ecran.indice)}</div>
			{/if}
		</div>

		<div class="reponses">
			{#each ecran.demandes as d, i (d.type)}
				{#if notes}
					{#if i < reveles}
						{#if notes[i].juste && d.mode !== 'carte'}
							<div class="carte-reponse juste">
								{@render rond('✓', 'ok')}
								<div class="texte"><div class="petit">{libelleType(d.type, ecran.code)}</div><div class="fort">{valeur(ecran.code, d.type)}</div></div>
							</div>
						{:else}
							<div class={['carte-reponse bloc', { juste: notes[i].juste, faux: !notes[i].juste }]}>
								<div class="entete">{@render rond(notes[i].juste ? '✓' : '✕', notes[i].juste ? 'ok' : 'ko')}<span class="fort">{libelleType(d.type, ecran.code)}</span></div>
								{#if d.mode === 'qcm'}
									<div class="grille">
										{#each d.options ?? [] as o (o)}
											<div class={['choix', { bon: o === ecran.code, mauvais: o === notes[i].valeur && o !== ecran.code }]}>{o === ecran.code ? '✓ ' : o === notes[i].valeur ? '✕ ' : ''}{valeur(o, d.type)}</div>
										{/each}
									</div>
									<div class="explication">
										{#if notes[i].valeur}Vous avez choisi <strong>{valeur(notes[i].valeur!, d.type)}</strong> : {explication(d.type, notes[i].valeur!)}{:else}Sans réponse.{/if}
									</div>
								{:else if d.mode === 'saisie'}
									<div class="lignes">
										<div class="ligne donnee">
											{#if notes[i].valeur}
												<span class="barre">{notes[i].valeur}</span>
												{#if notes[i].reconnu}<span class="precision">{d.type === 'nom' ? notes[i].reconnu : territoire(notes[i].reconnu!).nom}</span>{/if}
											{:else}
												<span class="precision">Sans réponse</span>
											{/if}
										</div>
										<div class="ligne bonne"><span class="valeur-bonne">{valeur(ecran.code, d.type)}</span>{#if d.type !== 'nom'}<span class="precision-bonne">{t.nom}</span>{/if}</div>
									</div>
								{:else}
									{@render zoneCarte(i, notes[i], '300px')}
								{/if}
							</div>
						{/if}
					{:else if saisies[i] != null}
						<!-- pas encore corrigée : elle garde l'aspect d'une réponse donnée -->
						<div class="carte-reponse donnee">
							{@render rond('?', 'info')}
							<div class="texte"><div class="petit">{libelleType(d.type, ecran.code)}</div><div class="fort">{retenue(d, saisies[i]!)}</div></div>
						</div>
					{:else}
						<div class="carte-reponse attente">{@render rond('?', 'gris')}<span class="moyen">{libelleType(d.type, ecran.code)}</span></div>
					{/if}
				{:else if i === actif}
					<div class={['carte-reponse bloc active', { serre: d.mode === 'carte' }]}>
						{#if d.mode === 'saisie'}
							<label class="entete" for="saisie">{@render rond('?', 'accent')}<span class="fort">{question(d.type)}</span></label>
							<form class="saisie" onsubmit={(e) => { e.preventDefault(); validerSaisie(); }}>
								<input id="saisie" class="input" bind:this={champ} bind:value={brouillon} inputmode={d.type === 'numero' ? 'numeric' : 'text'} autocomplete="off" autocorrect="off" autocapitalize={d.type === 'numero' ? 'characters' : 'words'} spellcheck="false" enterkeyhint={saisies.some((v, k) => v === null && k !== i) ? 'next' : 'done'} />
							</form>
							{#if d.type === 'numero'}
								<div class="corse"><span class="hint">Corse :</span><button type="button" class="suggest" onclick={() => (brouillon = '2A')}>2A</button><button type="button" class="suggest" onclick={() => (brouillon = '2B')}>2B</button></div>
							{/if}
						{:else}
							<div class="entete">{@render rond('?', 'accent')}<span class="fort">{question(d.type)}</span></div>
							{#if d.mode === 'qcm'}
								<div class="grille">
									{#each d.options ?? [] as o (o)}
										<button type="button" class={['option', { choisie: saisies[i] === o }]} aria-pressed={saisies[i] === o} onclick={() => choisir(i, o)}>{valeur(o, d.type)}</button>
									{/each}
								</div>
							{:else}
								{@render zoneCarte(i, null, '300px')}
							{/if}
						{/if}
					</div>
				{:else if saisies[i] != null}
					<button type="button" class="carte-reponse donnee" onclick={() => activer(i)} aria-label="Modifier la réponse : {libelleType(d.type, ecran.code)}">
						{@render rond('?', 'info')}
						<div class="texte"><div class="petit">{libelleType(d.type, ecran.code)}</div><div class="fort">{retenue(d, saisies[i]!)}</div></div>
					</button>
				{:else}
					<button type="button" class="carte-reponse attente" onclick={() => activer(i)}>{@render rond('?', 'gris')}<span class="moyen">{aVenir(d)}</span></button>
				{/if}
			{/each}
		</div>

		<div class="bas">
			{#if notes}
				<Button disabled={reveles < notes.length || occupe} onclick={continuer}>{dernier ? 'Terminer' : 'Suivant'}</Button>
			{:else}
				<Button disabled={occupe} onclick={() => valider()}>Valider</Button>
			{/if}
		</div>
	</div>

	{#if pleinEcran === 'indice'}
		<div class="plein-ecran" role="dialog" aria-modal="true" aria-label="Carte en plein écran">
			<MapGL
				bind:this={grande}
				anonyme
				calques={SANS_ETIQUETTE}
				cadre={cadreIndice}
				marge={0.08}
				retrait={{ haut: 80, bas: 90 }}
				couleur={couleurIndice}
				surlignes={[{ code: ecran.code, trait: 'var(--accent-strong)' }]}
				cliquables={[]}
				label="Carte en plein écran : le territoire à reconnaître est en couleur"
			/>
			<div class="rappel">
				<IconButton icone="croix" label="Fermer la carte" onclick={() => (pleinEcran = null)} />
				<div class="bulle"><span class="type">{libelleType('lieu', ecran.code)}</span><span>Quel est ce territoire ?</span></div>
			</div>
			<div class="zoom-grand">
				<IconButton label="Zoomer" onclick={() => grande?.zoomer(1.6)}>+</IconButton>
				<IconButton label="Dézoomer" onclick={() => grande?.zoomer(1 / 1.6)}>−</IconButton>
			</div>
			<div class="action"><Button onclick={() => (pleinEcran = null)}>Fermer</Button></div>
		</div>
	{:else if pleinEcran}
		{const i = $derived(notes ? ecran.demandes.findIndex((d) => d.mode === 'carte') : actif)}
		<div class="plein-ecran" role="dialog" aria-modal="true" aria-label="Carte en plein écran">
			<MapGL
				bind:this={grande}
				anonyme
				calques={SANS_ETIQUETTE}
				cadre={cadreJeu}
				marge={0.08}
				retrait={{ haut: 80, bas: 90 }}
				couleur={notes ? couleurCorrection(notes[i]) : couleurQuestion(i)}
				surlignes={!notes && saisies[i] && !estOutreMer(saisies[i]!) ? [{ code: saisies[i]!, trait: 'var(--accent-strong)' }] : []}
				cliquables={notes ? [] : enJeuHexagone}
				tailleMin={24}
				label="Carte en plein écran"
				onchoix={(code) => (saisies[i] = code)}
			/>
			<div class="rappel">
				<IconButton icone="croix" label="Fermer la carte" onclick={() => (pleinEcran = null)} />
				<div class="bulle"><span class="type">{libelleType(ecran.indice, ecran.code)}</span>{#if ecran.indice !== 'lieu'}<strong>{valeur(ecran.code, ecran.indice)}</strong>{/if}<span>· Où est-il ?</span></div>
			</div>
			<div class="zoom-grand">
				<IconButton label="Zoomer" onclick={() => grande?.zoomer(1.6)}>+</IconButton>
				<IconButton label="Dézoomer" onclick={() => grande?.zoomer(1 / 1.6)}>−</IconButton>
			</div>
			<div class="action">
				{#if notes}
					<Button onclick={() => (pleinEcran = null)}>Fermer</Button>
				{:else}
					<Button disabled={!saisies[i]} onclick={() => (pleinEcran = null)}>Choisir ce département</Button>
				{/if}
			</div>
		</div>
	{/if}

	{#if popup === 'quitter'}
		<Modal label={quizz ? 'Quitter le quizz' : "Quitter l'entraînement"} centre onfermer={() => (popup = null)}>
			<h2 class="titre-popup">{quizz ? 'Quitter le quizz ?' : "Quitter l'entraînement ?"}</h2>
			<p class="texte-popup">{quizz ? 'Les réponses de ce quizz seront perdues. Vous pourrez le relancer avec le même lien.' : "Pas d'inquiétude : votre partie est sauvegardée. Vous pourrez la reprendre plus tard, là où vous vous êtes arrêté."}</p>
			<div class="boutons-popup">
				<Button onclick={() => (popup = null)}>{quizz ? 'Continuer le quizz' : 'Continuer la partie'}</Button>
				<Button variante="secondary" onclick={onquitter}>Quitter</Button>
			</div>
		</Modal>
	{:else if popup === 'sansReponse'}
		<Modal label="Une question est sans réponse" centre onfermer={() => (popup = null)}>
			<h2 class="titre-popup">Une question est sans réponse</h2>
			<p class="texte-popup doux">Si vous validez, elle comptera comme « je ne sais pas ».</p>
			<div class="boutons-popup">
				<Button onclick={() => { popup = null; const j = saisies.findIndex((s) => s === null); if (j >= 0) activer(j); }}>Répondre</Button>
				<Button variante="secondary" onclick={() => valider(true)}>Valider quand même</Button>
			</div>
		</Modal>
	{/if}
{/if}

<style>
	.session { padding: 14px var(--page-x) 24px; gap: var(--sp-3); }
	header { display: flex; align-items: center; gap: var(--sp-3); }
	.progression { flex: 1; height: 12px; border-radius: var(--r-pill); background: var(--neutral); overflow: hidden; }
	.progression div { height: 100%; background: var(--accent); border-radius: var(--r-xs); transition: width 0.3s; }
	.compteur { font-size: var(--fs-md); font-weight: 900; }

	.indice { position: relative; background: var(--ink); color: var(--white); border-radius: var(--r-xl); padding: 14px 20px 16px; text-align: center; }
	.indice.lieu { padding: 14px 16px 16px; }
	.indice .type { font-size: var(--fs-sm); font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--yellow); }
	.valeur { font-size: var(--fs-hero); font-weight: 900; line-height: 1.1; margin-top: 2px; overflow-wrap: anywhere; }
	.valeur.grande { font-size: var(--fs-display); line-height: 1.05; margin-top: 0; }
	.formes { display: flex; gap: var(--sp-2); margin-top: var(--sp-2); }
	.forme { flex: 1; height: 150px; border-radius: var(--r-md); background: var(--surface); display: flex; align-items: center; justify-content: center; }
	.forme svg { width: 130px; height: 130px; }
	.forme path { fill: var(--accent); stroke: var(--accent); stroke-width: 1.5; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
	.position { position: relative; flex: 1.2; height: 150px; border-radius: var(--r-md); overflow: hidden; background: var(--sea); }
	.position :global(.agrandir) { position: absolute; right: 6px; bottom: 6px; z-index: 1; }

	.reponses { display: flex; flex-direction: column; gap: var(--sp-2); }
	.carte-reponse { display: flex; align-items: center; gap: var(--sp-2); border-radius: var(--r-md); padding: 10px 14px; border: 2px solid transparent; text-align: left; width: 100%; box-sizing: border-box; font-family: inherit; color: var(--ink); animation: apparition 0.25s ease-out; }
	.carte-reponse.bloc { display: block; padding: 12px 14px; }
	.carte-reponse.bloc.serre, .carte-reponse.bloc.faux, .carte-reponse.bloc.juste { padding: 12px; }
	.carte-reponse.donnee { background: var(--info-soft); border-color: var(--info); }
	.carte-reponse.active { background: var(--surface); border-color: var(--accent-line); }
	.carte-reponse.attente { background: transparent; border: 2px dashed var(--neutral-strong); color: var(--muted); }
	.carte-reponse.juste { background: var(--ok-soft); border-color: var(--ok); }
	.carte-reponse.faux { background: var(--ko-soft); border-color: var(--ko); }
	.rond { width: 26px; height: 26px; flex: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: var(--fs-md); font-weight: 900; color: var(--white); }
	.rond.accent { background: var(--accent); color: var(--on-accent); }
	.rond.info { background: var(--info-strong); }
	.rond.gris { background: var(--neutral); color: var(--muted); }
	.rond.ok { background: var(--ok); animation: pop 0.35s ease-out; }
	.rond.ko { background: var(--ko); animation: pop 0.35s ease-out; }
	.texte { flex: 1; min-width: 0; }
	.petit { font-size: var(--fs-xs); font-weight: 800; text-transform: uppercase; }
	.donnee .petit { color: var(--info-ink); }
	.juste .petit { color: var(--ok-ink); }
	.fort { font-size: var(--fs-md); font-weight: 900; }
	.moyen { font-size: var(--fs-md); font-weight: 800; }
	.entete { display: flex; align-items: center; gap: var(--sp-2); margin-bottom: 10px; padding-left: 2px; }
	.grille { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
	.option { font-family: inherit; overflow-wrap: anywhere; }
	.option.choisie { background: var(--accent); color: var(--on-accent); }
	.choix { min-height: 52px; padding: 4px 8px; border-radius: var(--r-md); display: flex; align-items: center; justify-content: center; text-align: center; font-size: var(--fs-md); font-weight: 800; background: var(--surface); color: var(--outline); overflow-wrap: anywhere; }
	.choix.bon { background: var(--ok); color: var(--white); }
	.choix.mauvais { background: var(--ko); color: var(--white); }
	.explication { font-size: var(--fs-sm); font-weight: 700; margin-top: 10px; }
	.saisie { display: flex; gap: var(--sp-2); }
	.saisie .input { flex: 1; min-width: 0; }
	.corse { display: flex; align-items: center; gap: var(--sp-2); margin-top: 10px; }
	.corse .hint { font-size: var(--fs-sm); }
	.lignes { display: flex; flex-direction: column; gap: var(--sp-2); }
	.ligne { display: flex; align-items: center; gap: var(--sp-2); border-radius: var(--r-md); padding: 10px 12px; }
	.ligne.donnee { background: var(--surface); }
	.ligne.bonne { background: var(--ok-soft); }
	.faux .ligne.bonne { background: var(--surface); }
	.barre { font-size: var(--fs-xl); font-weight: 900; color: var(--ko-ink); text-decoration: line-through; overflow-wrap: anywhere; }
	.precision { font-size: var(--fs-sm); font-weight: 700; color: var(--muted); }
	.valeur-bonne { font-size: var(--fs-xl); font-weight: 900; color: var(--ok-ink); }
	.precision-bonne { font-size: var(--fs-sm); font-weight: 700; color: var(--ok-ink); }

	.cadre-carte { position: relative; border-radius: var(--r-md); background: var(--field); overflow: hidden; }
	.zoom { position: absolute; right: 8px; top: 8px; display: flex; flex-direction: column; gap: var(--sp-2); }
	.cadre-carte :global(.plein) { position: absolute; right: 8px; bottom: 8px; }
	.tuiles-om { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-2); margin-top: var(--sp-2); }
	.tuiles-om.seules { margin-top: 0; }

	.bas { margin-top: auto; padding-top: var(--sp-2); display: flex; flex-direction: column; gap: var(--sp-2); position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); }

	.plein-ecran { position: fixed; inset: 0; z-index: 15; background: var(--field); }
	.rappel { position: absolute; left: var(--page-x); right: var(--page-x); top: calc(14px + env(safe-area-inset-top)); display: flex; align-items: center; gap: var(--sp-3); }
	.bulle { flex: 1; min-width: 0; background: var(--ink); color: var(--white); border-radius: var(--r-pill); padding: 10px 16px; display: flex; align-items: baseline; gap: var(--sp-2); font-size: var(--fs-md); font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.bulle .type { font-size: var(--fs-xs); letter-spacing: 0.06em; text-transform: uppercase; color: var(--yellow); }
	.zoom-grand { position: absolute; right: var(--page-x); top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: var(--sp-2); }
	.action { position: absolute; left: var(--page-x); right: var(--page-x); bottom: calc(24px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; max-width: 448px; margin: 0 auto; }

	.titre-popup { font-size: var(--fs-xl); font-weight: 900; }
	.texte-popup { margin-top: var(--sp-2); font-size: var(--fs-md); line-height: 1.45; }
	.texte-popup.doux { font-weight: 700; color: var(--muted); line-height: 1.4; }
	.boutons-popup { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }

	.chargement { align-items: center; justify-content: center; gap: var(--sp-6); padding: var(--sp-6); }
	.chargement h1 { font-size: var(--fs-xl); font-weight: 900; }
	.jauge { width: 220px; height: 10px; border-radius: var(--r-pill); background: var(--line); overflow: hidden; }
	.jauge div { height: 100%; border-radius: var(--r-xs); background: var(--accent); animation: remplir 1.8s ease-in-out 1 forwards; }
	@keyframes remplir { from { width: 8%; } to { width: 100%; } }
</style>
