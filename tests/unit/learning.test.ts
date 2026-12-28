import { describe, expect, it } from 'vitest';
import { appliquerReponse, cle, indexer, lotSuivant, oubliees, rappel, regionComplete, statutTerritoire, TOUS_LES_TYPES } from '#lib/domain/learning.ts';
import { niveau, niveauFranchi, prochainPalier } from '#lib/domain/levels.ts';
import type { Caracteristique } from '#lib/domain/types.ts';

const T0 = new Date('2026-12-01T10:00:00Z');

/** Enchaîne des réponses (true = juste) sur une même caractéristique. */
function suite(reponses: boolean[], depart?: Caracteristique) {
	let c = depart;
	const transitions = [];
	for (const [i, juste] of reponses.entries()) {
		const r = appliquerReponse(c, '35', 'numero', juste, `s${i}`, new Date(T0.getTime() + i * 60_000));
		c = r.carac;
		transitions.push(r.transition);
	}
	return { carac: c!, transitions };
}

describe('statuts d’une caractéristique', () => {
	it('passe à « en cours » dès la première réponse', () => {
		const { carac, transitions } = suite([false]);
		expect(carac.statut).toBe('enCours');
		expect(carac.serie).toBe(0);
		expect(transitions[0].avant).toBeNull();
	});

	it('devient apprise après 3 bonnes réponses d’affilée', () => {
		expect(suite([true, true]).carac.statut).toBe('enCours');
		const { carac, transitions } = suite([true, true, true]);
		expect(carac.statut).toBe('appris');
		expect(transitions[2].apprise).toBe(true);
		expect(carac.fsrs).not.toBeNull();
		expect(carac.apprisLe).not.toBeNull();
	});

	it('une erreur remet la série à zéro', () => {
		const { carac } = suite([true, true, false, true, true]);
		expect(carac.statut).toBe('enCours');
		expect(carac.serie).toBe(2);
	});

	it('une erreur sur une caractéristique apprise la fait passer à « oublié »', () => {
		const { carac } = suite([true, true, true, false]);
		expect(carac.statut).toBe('oublie');
		expect(carac.serie).toBe(0);
	});

	it('revient à « appris » après 2 bonnes réponses d’affilée', () => {
		expect(suite([true, true, true, false, true]).carac.statut).toBe('oublie');
		const { carac, transitions } = suite([true, true, true, false, true, true]);
		expect(carac.statut).toBe('appris');
		expect(transitions[5].apprise).toBe(true);
		// une erreur entre les deux fait repartir de zéro
		expect(suite([true, true, true, false, true, false, true]).carac.statut).toBe('oublie');
	});

	it('donne une probabilité de rappel à 7 jours une fois apprise', () => {
		const { carac } = suite([true, true, true]);
		const p = rappel(carac, T0, 7);
		expect(p).toBeGreaterThan(0);
		expect(p).toBeLessThanOrEqual(1);
		expect(rappel(suite([true]).carac, T0, 7)).toBeNull();
	});
});

const apprise = (code: string, type: Caracteristique['type'], statut: Caracteristique['statut'] = 'appris'): Caracteristique => ({ code, type, statut, serie: 0, derniereSession: 's', fsrs: null, apprisLe: null });
const tout = (code: string) => TOUS_LES_TYPES.map((t) => apprise(code, t));

describe('statut d’un territoire', () => {
	it('appris si les quatre caractéristiques le sont', () => {
		expect(statutTerritoire('35', indexer(tout('35')))).toBe('appris');
		expect(statutTerritoire('35', indexer(tout('35').slice(0, 3)))).toBe('enCours');
		expect(statutTerritoire('35', indexer([]))).toBe('nouveau');
	});
	it('oublié dès qu’une caractéristique l’est', () => {
		const c = indexer([...tout('35').slice(0, 3), apprise('35', 'lieu', 'oublie')]);
		expect(statutTerritoire('35', c)).toBe('oublie');
		expect(oubliees(c).map((x) => cle(x.code, x.type))).toEqual(['35|lieu']);
	});
	it('région complète quand tous ses territoires sont appris', () => {
		expect(regionComplete(['22', '29'], indexer([...tout('22'), ...tout('29')]))).toBe(true);
		expect(regionComplete(['22', '29'], indexer(tout('22')))).toBe(false);
	});
});

describe('lots du mode histoire', () => {
	const region = ['22', '29', '35', '56', '44', '49', '53'];
	it('débloque un premier lot de la taille demandée', () => {
		expect(lotSuivant(region, [], [], indexer([]), 5, 0.8)).toEqual(['22', '29', '35', '56', '44']);
	});
	it('attend le seuil d’acquisition avant le lot suivant', () => {
		const lot = ['22', '29', '35', '56', '44'];
		expect(lotSuivant(region, lot, lot, indexer(lot.slice(0, 3).flatMap(tout)), 5, 0.8)).toEqual([]);
		expect(lotSuivant(region, lot, lot, indexer(lot.slice(0, 4).flatMap(tout)), 5, 0.8)).toEqual(['49', '53']);
	});
	it('ne débloque plus rien quand tout est ouvert', () => {
		expect(lotSuivant(region, region, region, indexer(region.flatMap(tout)), 5, 0.8)).toEqual([]);
	});
});

describe('niveaux', () => {
	it('un niveau par dizaine de territoires appris', () => {
		expect(niveau(0).libelle).toBe('Débutant');
		expect(niveau(9).niveau).toBe(0);
		expect(niveau(10).libelle).toBe('Niveau 1 · Promeneur');
		expect(niveau(19).niveau).toBe(1);
		expect(niveau(20).titre).toBe('Touriste');
		expect(niveau(100).libelle).toBe('Niveau 10 · Grand Cartographe');
		expect(niveau(106).complet).toBe(false);
		expect(niveau(107)).toEqual({ niveau: 10, titre: 'Cartographe Légendaire', libelle: 'Cartographe Légendaire', complet: true });
	});
	it('annonce le prochain palier', () => {
		expect(prochainPalier(19)).toMatchObject({ seuil: 20, reste: 1 });
		expect(prochainPalier(100)).toMatchObject({ seuil: 107, reste: 7 });
		expect(prochainPalier(107)).toBeNull();
	});
	it('détecte un niveau franchi pendant une session', () => {
		expect(niveauFranchi(18, 20)).toBe(2);
		expect(niveauFranchi(18, 19)).toBeNull();
		expect(niveauFranchi(101, 107)).toBeNull();
	});
});
