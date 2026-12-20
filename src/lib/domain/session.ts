/**
 * Composition d'une session d'entraînement et notation d'un écran. Module pur.
 */
import { cle, echeance, estDue, SERIE_APPRIS, type Caracs } from './learning';
import { espacer, leurres, melanger, ORDRE_TYPES, tirer, typesPossibles, type Contexte, type Hasard } from './questions';
import { evaluerSaisie } from './search';
import {
	TYPES,
	type Caracteristique,
	type Demande,
	type Ecran,
	type Evolution,
	type Parametres,
	type ReponseDonnee,
	type Territoire,
	type TypeCarac
} from './types';

type Candidat = { code: string; type: TypeCarac };

/** Mode Auto : QCM tant que la caractéristique compte moins de 2 bonnes réponses d'affilée. */
export function modeDeReponse(type: TypeCarac, p: Parametres, carac: Caracteristique | undefined): Demande['mode'] {
	if (type === 'lieu') return 'carte';
	if (p.mode === 'qcm') return 'qcm';
	if (p.mode === 'saisie') return 'saisie';
	if (!carac) return 'qcm';
	if (carac.statut === 'appris') return 'saisie';
	return carac.serie >= SERIE_APPRIS - 1 ? 'saisie' : 'qcm';
}

/**
 * Caractéristiques à poser, par ordre de priorité :
 * oubliées, révisions dues, en cours, nouvelles, puis déjà apprises (échéance la plus proche d'abord).
 */
export function prioriser(perimetre: string[], caracs: Caracs, p: Parametres, maintenant: Date, seulementOubliees = false): Candidat[] {
	const types = typesPossibles(p);
	const classes: Candidat[][] = [[], [], [], [], []];
	const dates = new Map<Candidat, number>();
	for (const code of perimetre) {
		for (const type of types) {
			const c = caracs.get(cle(code, type));
			const cand = { code, type };
			if (!c) classes[3].push(cand);
			else if (c.statut === 'oublie') classes[0].push(cand);
			else if (estDue(c, maintenant)) classes[1].push(cand);
			else if (c.statut === 'enCours') classes[2].push(cand);
			else {
				classes[4].push(cand);
				dates.set(cand, echeance(c)?.getTime() ?? Infinity);
			}
		}
	}
	if (seulementOubliees) return classes[0];
	classes[4].sort((a, b) => dates.get(a)! - dates.get(b)!);
	return classes.flat();
}

/**
 * Compose les écrans d'une session : au plus `p.nbQuestions` réponses attendues,
 * regroupées par territoire, sans deux écrans de suite sur le même territoire.
 */
export function composerSession(opts: {
	perimetre: string[];
	caracs: Caracs;
	params: Parametres;
	maintenant: Date;
	hasard: Hasard;
	ctx: Contexte;
	seulementOubliees?: boolean;
}): Ecran[] {
	const { perimetre, caracs, params: p, hasard, ctx } = opts;
	const retenus = prioriser(perimetre, caracs, p, opts.maintenant, opts.seulementOubliees).slice(0, Math.max(1, p.nbQuestions));

	const groupes = new Map<string, TypeCarac[]>();
	for (const c of retenus) groupes.set(c.code, [...(groupes.get(c.code) ?? []), c.type]);

	const demande = (code: string, type: TypeCarac): Demande => {
		const mode = modeDeReponse(type, p, caracs.get(cle(code, type)));
		return mode === 'qcm' ? { type, mode, options: leurres(code, type, perimetre, ctx, hasard) } : { type, mode };
	};
	const ecran = (code: string, indice: TypeCarac, types: TypeCarac[]): Ecran => ({
		code,
		indice,
		demandes: TYPES.filter((t) => types.includes(t)).map((t) => demande(code, t))
	});

	const ecrans: Ecran[] = [];
	for (const [code, types] of groupes) {
		if (p.indice !== 'aleatoire') {
			ecrans.push(ecran(code, p.indice, types));
			continue;
		}
		const libres = ORDRE_TYPES.filter((t) => !types.includes(t));
		if (libres.length) {
			ecrans.push(ecran(code, tirer(libres, hasard), types));
		} else {
			// les quatre caractéristiques sont à poser : l'une sert d'indice, puis revient plus tard
			const t = tirer(types, hasard);
			ecrans.push(ecran(code, t, types.filter((x) => x !== t)));
			ecrans.push(ecran(code, tirer(ORDRE_TYPES.filter((x) => x !== t), hasard), [t]));
		}
	}
	return espacer(melanger(ecrans, hasard));
}

/** Nombre de réponses attendues (points) d'une liste d'écrans. */
export const totalPoints = (ecrans: Ecran[]) => ecrans.reduce((n, e) => n + e.demandes.length, 0);

/** Rang (à partir de 1) de la première réponse de l'écran `position`. */
export const rangQuestion = (ecrans: Ecran[], position: number) => totalPoints(ecrans.slice(0, position)) + 1;

/**
 * Note les réponses d'un écran. `saisies[i]` est un code (QCM, carte), un texte (saisie)
 * ou null : une question validée sans réponse compte comme une erreur.
 */
export function noterEcran(
	ecran: Ecran,
	saisies: (string | null)[],
	tous: Territoire[],
	valeur: (code: string, type: TypeCarac) => string
): ReponseDonnee[] {
	const cible = tous.find((t) => t.code === ecran.code)!;
	return ecran.demandes.map((d, i) => {
		const v = saisies[i]?.trim() ? saisies[i]!.trim() : null;
		if (v === null) return { type: d.type, mode: d.mode, valeur: null, juste: false, reconnu: null };
		if (d.mode === 'saisie') {
			const e = evaluerSaisie(d.type, v, cible, tous);
			return { type: d.type, mode: d.mode, valeur: v, juste: e.juste, reconnu: e.reconnu };
		}
		if (d.mode === 'carte') return { type: d.type, mode: d.mode, valeur: v, juste: v === ecran.code, reconnu: v };
		// QCM : deux territoires peuvent afficher la même valeur (Paris, préfecture de Paris)
		return { type: d.type, mode: d.mode, valeur: v, juste: valeur(v, d.type) === valeur(ecran.code, d.type), reconnu: v };
	});
}

/** Évolution affichée dans « Progression par département ». */
export function evolution(avant: Caracteristique | undefined, juste: boolean): Evolution {
	if (juste) return 'progres';
	if (!avant) return 'egal';
	return avant.statut === 'appris' || avant.serie > 0 ? 'recul' : 'egal';
}
