import Dexie, { type EntityTable, type Table } from 'dexie';
import {
	PARAMS_ENTRAINEMENT,
	PARAMS_QUIZZ,
	type Caracteristique,
	type Profil,
	type Reglages,
	type ReponseJournal,
	type SessionEnCours,
	type SessionTerminee
} from '#lib/domain/types.ts';

/** Version du schéma : à incrémenter avec une migration Dexie à chaque changement. */
export const VERSION_SCHEMA = 1;

export class Base extends Dexie {
	profil!: EntityTable<Profil, 'cle'>;
	reglages!: EntityTable<Reglages, 'cle'>;
	caracteristiques!: Table<Caracteristique, [string, string]>;
	reponses!: EntityTable<ReponseJournal, 'id'>;
	sessions!: EntityTable<SessionTerminee, 'id'>;
	enCours!: EntityTable<SessionEnCours, 'cle'>;

	constructor() {
		super('territoires');
		this.version(VERSION_SCHEMA).stores({
			profil: 'cle',
			reglages: 'cle',
			caracteristiques: '[code+type], statut',
			reponses: '++id, session, date',
			sessions: 'id, date',
			enCours: 'cle'
		});
	}
}

export const db = new Base();

export const profilVide = (): Profil => ({
	cle: 'moi',
	prenom: '',
	creeLe: new Date().toISOString(),
	onboardingTermine: false,
	regionEnCours: null,
	regionsTerminees: [],
	debloques: [],
	lot: [],
	apprisUneFois: []
});

export const reglagesParDefaut = (): Reglages => ({
	cle: 'moi',
	sons: true,
	vibrations: true,
	entrainement: { ...PARAMS_ENTRAINEMENT },
	quizz: { ...PARAMS_QUIZZ },
	selectionCustom: [],
	selectionQuizz: [],
	explorer: { numero: true, nom: true, chefLieu: true }
});

export async function lireProfil(): Promise<Profil> {
	return (await db.profil.get('moi')) ?? profilVide();
}

export async function lireReglages(): Promise<Reglages> {
	const r = await db.reglages.get('moi');
	const d = reglagesParDefaut();
	return r ? { ...d, ...r, entrainement: { ...d.entrainement, ...r.entrainement }, quizz: { ...d.quizz, ...r.quizz }, explorer: { ...d.explorer, ...r.explorer } } : d;
}

/** Svelte enveloppe l'état dans des proxys, qu'IndexedDB ne sait pas cloner. */
export const brut = <T>(v: T): T => JSON.parse(JSON.stringify(v));
