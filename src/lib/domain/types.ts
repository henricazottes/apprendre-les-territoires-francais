import type { Card } from 'ts-fsrs';

export type TypeCarac = 'numero' | 'nom' | 'chefLieu' | 'lieu';
/** Pas de ligne en base = « pas commencé ». */
export type Statut = 'enCours' | 'appris' | 'oublie';
export type StatutTerritoire = Statut | 'nouveau';

/** Ordre d'affichage des réponses sur un écran de question (maquettes 4a, 4c, 4d). */
export const TYPES: TypeCarac[] = ['nom', 'chefLieu', 'numero', 'lieu'];

export type Territoire = {
	code: string;
	nom: string;
	chefLieu: string;
	libelleChefLieu: 'Préfecture' | 'Chef-lieu';
	region: string;
	voisins: string[];
	population: number;
	gentile: string;
	resume: string;
	photo: { fichier: string; auteur: string; licence: string; source: string };
	wikipedia: string;
	/** Autres saisies acceptées pour le chef-lieu */
	alias?: string[];
	/** Position du libellé sur la carte (repère des tracés) */
	centre: [number, number];
};

export type Region = {
	code: string;
	nom: string;
	couleur: string;
	territoires: string[];
	voisines: string[];
};

export type Caracteristique = {
	code: string;
	type: TypeCarac;
	statut: Statut;
	/** Bonnes réponses d'affilée dans le statut courant */
	serie: number;
	/** Identifiant de la dernière session où elle a été posée */
	derniereSession: string;
	/** Carte ts-fsrs, créée au passage à « appris » */
	fsrs: Card | null;
	apprisLe: string | null;
};

export type Indice = TypeCarac | 'aleatoire';
export type ModeReponse = 'auto' | 'qcm' | 'saisie';

export type Parametres = {
	indice: Indice;
	/** Types demandés ; ignoré quand `toutesLesAutres` est vrai */
	reponses: TypeCarac[];
	toutesLesAutres: boolean;
	mode: ModeReponse;
	nbQuestions: number;
};

export type ParametresEntrainement = Parametres & {
	tailleLot: number;
	/** Part des caractéristiques du lot à apprendre avant de débloquer le suivant (0 à 1) */
	seuil: number;
};

export const PARAMS_ENTRAINEMENT: ParametresEntrainement = {
	indice: 'aleatoire',
	reponses: [],
	toutesLesAutres: true,
	mode: 'auto',
	nbQuestions: 20,
	tailleLot: 5,
	seuil: 0.8
};

export const PARAMS_QUIZZ: Parametres = {
	indice: 'aleatoire',
	reponses: [],
	toutesLesAutres: true,
	mode: 'auto',
	nbQuestions: 10
};

/** Une réponse attendue sur un écran de question. */
export type Demande = {
	type: TypeCarac;
	mode: 'qcm' | 'saisie' | 'carte';
	/** QCM : codes des quatre territoires proposés (dont le bon), dans l'ordre d'affichage */
	options?: string[];
};

/** Un écran de question : un territoire, un indice, une ou plusieurs réponses attendues. */
export type Ecran = {
	code: string;
	indice: TypeCarac;
	demandes: Demande[];
};

/** Réponse donnée : un code de territoire (QCM, carte), un texte (saisie), ou rien. */
export type ReponseDonnee = {
	type: TypeCarac;
	mode: Demande['mode'];
	valeur: string | null;
	juste: boolean;
	/** Saisie libre : territoire que la saisie désigne, s'il y en a un */
	reconnu?: string | null;
};

export type Evolution = 'progres' | 'egal' | 'recul';

export type SousMode = 'histoire' | 'custom' | 'oublies' | 'quizz';

export type SessionEnCours = {
	cle: 'entrainement' | 'quizz';
	id: string;
	sousMode: SousMode;
	debut: string;
	ecrans: Ecran[];
	/** Territoires sélectionnables sur les cartes des questions « lieu » */
	enJeu: string[];
	position: number;
	reponses: ReponseDonnee[][];
	/** Entraînement : évolution de chaque caractéristique posée, pour l'écran de résultats */
	suivi: { code: string; type: TypeCarac; evolution: Evolution; apprise: boolean }[];
	/** Entraînement : territoires appris au moins une fois au début de la session */
	apprisAvant: number;
	/** Entraînement : périmètre servant au déblocage du lot suivant */
	perimetre: string[];
	/** Quizz : code du lien, prénom de la personne qui défie, et si l'on joue en invité */
	quizz?: { code: string; de: string | null; invite: boolean };
};

export type SessionTerminee = {
	id: string;
	date: string;
	mode: 'entrainement' | 'quizz';
	sousMode: SousMode;
	score: number;
	total: number;
	territoires: string[];
	/** Entraînement : ce qu'affiche l'écran de résultats */
	bilan?: {
		niveauAtteint: number | null;
		apprisAvant: number;
		apprisApres: number;
		nouveaux: string[];
		caracsApprises: { code: string; type: TypeCarac }[];
		progression: { code: string; types: Partial<Record<TypeCarac, Evolution>> }[];
		regionComplete: string | null;
	};
	/** Quizz : erreurs à revoir et rappel du lien */
	quizz?: {
		code: string;
		de: string | null;
		invite: boolean;
		erreurs: { code: string; indice: TypeCarac; type: TypeCarac; valeur: string | null; reconnu: string | null }[];
	};
};

export type Profil = {
	cle: 'moi';
	prenom: string;
	creeLe: string;
	onboardingTermine: boolean;
	/** Mode histoire */
	regionEnCours: string | null;
	regionsTerminees: string[];
	/** Territoires débloqués, dans l'ordre d'arrivée */
	debloques: string[];
	/** Dernier lot débloqué */
	lot: string[];
	/** Territoires appris au moins une fois : ce compteur ne baisse jamais */
	apprisUneFois: string[];
};

export type Reglages = {
	cle: 'moi';
	sons: boolean;
	vibrations: boolean;
	entrainement: ParametresEntrainement;
	quizz: Parametres;
	/** Dernière sélection du mode custom et du quizz */
	selectionCustom: string[];
	selectionQuizz: string[];
	/** Calques de l'Explorer */
	explorer: { numero: boolean; nom: boolean; chefLieu: boolean };
};

export type ReponseJournal = {
	id?: number;
	date: string;
	code: string;
	type: TypeCarac;
	juste: boolean;
	mode: Demande['mode'];
	session: string;
};
