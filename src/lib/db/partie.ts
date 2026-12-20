/**
 * Parties (entraînement et quizz) : relie la logique pure de domain/ à la base locale.
 * Chaque réponse validée est enregistrée tout de suite, pour pouvoir reprendre après fermeture.
 */
import { CODES, REGIONS, TERRITOIRES, region, territoire, valeur, cleDeTri } from '#lib/data/index.ts';
import { appliquerReponse, cle, indexer, lotSuivant, oubliees, regionComplete, territoireAppris, type Caracs } from '#lib/domain/learning.ts';
import { niveauFranchi } from '#lib/domain/levels.ts';
import { mulberry32, type Contexte } from '#lib/domain/questions.ts';
import { genererQuestions, type Quizz } from '#lib/domain/quiz.ts';
import { composerSession, evolution, noterEcran } from '#lib/domain/session.ts';
import type { Profil, ReponseDonnee, SessionEnCours, SessionTerminee, SousMode, TypeCarac } from '#lib/domain/types.ts';
import { db, lireProfil, lireReglages } from './schema';

export const CONTEXTE: Contexte = {
	codes: CODES,
	voisins: (code) => territoire(code).voisins,
	valeur
};

const identifiant = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const trier = (codes: string[]) => [...codes].sort((a, b) => cleDeTri(a) - cleDeTri(b));

export async function lireCaracs(): Promise<Caracs> {
	return indexer(await db.caracteristiques.toArray());
}

/** Débloque des territoires (sans doublon) et en fait le lot en cours. */
function debloquer(profil: Profil, codes: string[]) {
	const nouveaux = codes.filter((c) => !profil.debloques.includes(c));
	if (!nouveaux.length) return [];
	profil.debloques = [...profil.debloques, ...nouveaux];
	profil.lot = nouveaux;
	return nouveaux;
}

/** Choix d'une région du mode histoire (2c, 2d) : son premier lot est débloqué. */
export async function choisirRegion(code: string): Promise<void> {
	const [profil, reglages, caracs] = await Promise.all([lireProfil(), lireReglages(), lireCaracs()]);
	if (profil.regionEnCours && profil.regionEnCours !== code && regionComplete(region(profil.regionEnCours).territoires, caracs)) {
		profil.regionsTerminees = [...new Set([...profil.regionsTerminees, profil.regionEnCours])];
	}
	profil.regionEnCours = code;
	const perimetre = trier(region(code).territoires);
	debloquer(profil, lotSuivant(perimetre, profil.debloques, [], caracs, reglages.entrainement.tailleLot, 0));
	await db.profil.put(profil);
}

export type EtatHistoire = {
	profil: Profil;
	caracs: Caracs;
	/** La région en cours est complète : il faut choisir la suivante (2d) */
	regionComplete: boolean;
	nbOubliees: number;
	enCours: SessionEnCours | undefined;
};

export async function etatEntrainement(): Promise<EtatHistoire> {
	const [profil, caracs, enCours] = await Promise.all([lireProfil(), lireCaracs(), db.enCours.get('entrainement')]);
	return {
		profil,
		caracs,
		regionComplete: !!profil.regionEnCours && regionComplete(region(profil.regionEnCours).territoires, caracs),
		nbOubliees: oubliees(caracs).length,
		enCours
	};
}

/**
 * Lance une session d'entraînement et l'enregistre comme partie en cours.
 * Renvoie null s'il n'y a rien à poser (aucun territoire dans le périmètre).
 */
export async function demarrerEntrainement(sousMode: Exclude<SousMode, 'quizz'>): Promise<SessionEnCours | null> {
	const [profil, reglages, caracs] = await Promise.all([lireProfil(), lireReglages(), lireCaracs()]);
	const p = reglages.entrainement;
	let perimetre: string[];
	let cible: string[]; // territoires visés, pour le déblocage du lot suivant

	if (sousMode === 'oublies') {
		perimetre = trier([...new Set(oubliees(caracs).map((c) => c.code))]);
		cible = [];
	} else if (sousMode === 'custom') {
		cible = trier(reglages.selectionCustom);
		if (!cible.some((c) => profil.debloques.includes(c))) {
			debloquer(profil, lotSuivant(cible, profil.debloques, profil.lot, caracs, p.tailleLot, p.seuil));
			await db.profil.put(profil);
		}
		perimetre = cible.filter((c) => profil.debloques.includes(c));
	} else {
		if (!profil.regionEnCours) return null;
		cible = trier(region(profil.regionEnCours).territoires);
		perimetre = profil.debloques;
	}
	if (!perimetre.length) return null;

	const id = identifiant();
	const ecrans = composerSession({
		perimetre,
		caracs,
		params: p,
		maintenant: new Date(),
		hasard: mulberry32(Math.floor(Math.random() * 2 ** 32)),
		ctx: CONTEXTE,
		seulementOubliees: sousMode === 'oublies'
	});
	if (!ecrans.length) return null;
	const session: SessionEnCours = {
		cle: 'entrainement',
		id,
		sousMode,
		debut: new Date().toISOString(),
		ecrans,
		enJeu: perimetre,
		position: 0,
		reponses: [],
		suivi: [],
		apprisAvant: profil.apprisUneFois.length,
		perimetre: cible
	};
	await db.enCours.put(session);
	return session;
}

/** Lance un quizz à partir de son code décodé. Rien n'est écrit dans la progression. */
export async function demarrerQuizz(q: Quizz, code: string, de: string | null, invite: boolean): Promise<SessionEnCours> {
	const session: SessionEnCours = {
		cle: 'quizz',
		id: identifiant(),
		sousMode: 'quizz',
		debut: new Date().toISOString(),
		ecrans: genererQuestions(q, CONTEXTE),
		enJeu: q.territoires,
		position: 0,
		reponses: [],
		suivi: [],
		apprisAvant: 0,
		perimetre: [],
		quizz: { code, de, invite }
	};
	await db.enCours.put(session);
	return session;
}

/**
 * Valide l'écran courant : note les réponses, met à jour la progression (entraînement
 * seulement) et enregistre la partie. `saisies[i]` vaut null pour « je ne sais pas ».
 */
export async function validerEcran(session: SessionEnCours, saisies: (string | null)[]): Promise<ReponseDonnee[]> {
	const ecran = session.ecrans[session.position];
	const notes = noterEcran(ecran, saisies, TERRITOIRES, valeur);
	session.reponses[session.position] = notes;

	if (session.cle === 'entrainement') {
		const maintenant = new Date();
		await db.transaction('rw', db.caracteristiques, db.reponses, db.profil, async () => {
			for (const n of notes) {
				const avant = await db.caracteristiques.get([ecran.code, n.type]);
				const { carac, transition } = appliquerReponse(avant, ecran.code, n.type, n.juste, session.id, maintenant);
				await db.caracteristiques.put(carac);
				await db.reponses.add({ date: maintenant.toISOString(), code: ecran.code, type: n.type, juste: n.juste, mode: n.mode, session: session.id });
				session.suivi.push({ code: ecran.code, type: n.type, evolution: evolution(avant, n.juste), apprise: transition.apprise });
			}
			// le compteur de territoires appris ne baisse jamais : il est mis à jour tout de suite
			const caracs = await lireCaracs();
			if (territoireAppris(ecran.code, caracs)) {
				const profil = await lireProfil();
				if (!profil.apprisUneFois.includes(ecran.code)) {
					profil.apprisUneFois = [...profil.apprisUneFois, ecran.code];
					await db.profil.put(profil);
				}
			}
		});
	}
	await db.enCours.put(JSON.parse(JSON.stringify(session)));
	return notes;
}

/** Passe à l'écran suivant. Renvoie false quand la partie est finie. */
export async function ecranSuivant(session: SessionEnCours): Promise<boolean> {
	session.position += 1;
	if (session.position >= session.ecrans.length) return false;
	await db.enCours.put(JSON.parse(JSON.stringify(session)));
	return true;
}

/** Clôt la partie : calcule le bilan, débloque le lot suivant, range la session dans l'historique. */
export async function terminer(session: SessionEnCours): Promise<SessionTerminee> {
	const notes = session.reponses.flat();
	const base = {
		id: session.id,
		date: new Date().toISOString(),
		sousMode: session.sousMode,
		score: notes.filter((n) => n.juste).length,
		total: session.ecrans.reduce((n, e) => n + e.demandes.length, 0),
		territoires: [...new Set(session.ecrans.map((e) => e.code))]
	};
	let terminee: SessionTerminee;

	if (session.cle === 'quizz') {
		const erreurs = session.ecrans.flatMap((e, i) =>
			(session.reponses[i] ?? []).filter((n) => !n.juste).map((n) => ({ code: e.code, indice: e.indice, type: n.type, valeur: n.valeur, reconnu: n.reconnu ?? null }))
		);
		terminee = { ...base, mode: 'quizz', quizz: { ...session.quizz!, erreurs } };
	} else {
		const [profil, reglages, caracs] = await Promise.all([lireProfil(), lireReglages(), lireCaracs()]);
		const p = reglages.entrainement;
		let nouveaux: string[] = [];
		let regionFinie: string | null = null;
		if (session.sousMode !== 'oublies') {
			nouveaux = debloquer(profil, lotSuivant(session.perimetre, profil.debloques, profil.lot, caracs, p.tailleLot, p.seuil));
		}
		if (profil.regionEnCours && !profil.regionsTerminees.includes(profil.regionEnCours) && regionComplete(region(profil.regionEnCours).territoires, caracs)) {
			profil.regionsTerminees = [...profil.regionsTerminees, profil.regionEnCours];
			regionFinie = profil.regionEnCours;
		}
		await db.profil.put(profil);

		const parCode = new Map<string, Partial<Record<TypeCarac, (typeof session.suivi)[number]['evolution']>>>();
		for (const s of session.suivi) parCode.set(s.code, { ...(parCode.get(s.code) ?? {}), [s.type]: s.evolution });
		terminee = {
			...base,
			mode: 'entrainement',
			bilan: {
				niveauAtteint: niveauFranchi(session.apprisAvant, profil.apprisUneFois.length),
				apprisAvant: session.apprisAvant,
				apprisApres: profil.apprisUneFois.length,
				nouveaux,
				caracsApprises: session.suivi.filter((s) => s.apprise).map(({ code, type }) => ({ code, type })),
				progression: [...parCode].map(([code, types]) => ({ code, types })),
				regionComplete: regionFinie
			}
		};
	}
	await db.transaction('rw', db.sessions, db.enCours, async () => {
		await db.sessions.put(terminee);
		await db.enCours.delete(session.cle);
	});
	return terminee;
}

export const abandonner = (cleSession: SessionEnCours['cle']) => db.enCours.delete(cleSession);

/** Régions proposées pour la suite du mode histoire : les voisines d'abord. */
export function regionsProposees(profil: Profil, caracs: Caracs) {
	const voisines = new Set(profil.regionEnCours ? region(profil.regionEnCours).voisines : []);
	const libres = REGIONS.filter((r) => r.code !== profil.regionEnCours && !regionComplete(r.territoires, caracs));
	const liste = libres.map((r) => ({ region: r, voisine: voisines.has(r.code) }));
	return [...liste.filter((l) => l.voisine), ...liste.filter((l) => !l.voisine)];
}

export { cle };
