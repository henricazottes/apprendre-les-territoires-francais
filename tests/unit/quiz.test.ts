import { describe, expect, it } from 'vitest';
import { CODES, HEXAGONE, OUTRE_MER, REGIONS_LIEN, region, territoire, valeur } from '#lib/data/index.ts';
import { mulberry32, type Contexte } from '#lib/domain/questions.ts';
import { ADJECTIFS, NOMS } from '#lib/domain/mots.ts';
import { decoder, dureeEstimee, encoder, genererQuestions, lienDePartage, VERSION, type Quizz } from '#lib/domain/quiz.ts';
import { totalPoints } from '#lib/domain/session.ts';
import { PARAMS_QUIZZ } from '#lib/domain/types.ts';

const ctx: Contexte = { codes: CODES, voisins: (c) => territoire(c).voisins, valeur };
const q = { territoires: [...region('BRE').territoires, '971', '988'].sort((a, b) => CODES.indexOf(a) - CODES.indexOf(b)), params: { ...PARAMS_QUIZZ, indice: 'numero' as const, mode: 'qcm' as const }, graine: 0xdeadbeef };

describe('lien de quizz', () => {
	const numeroQcm = { ...PARAMS_QUIZZ, indice: 'numero' as const, mode: 'qcm' as const, toutesLesAutres: true, reponses: [], nbQuestions: 10 };
	const code = (territoires: string[], params: Quizz['params'] = numeroQcm) => encoder({ territoires, params, graine: 0x9f2c41d7 }, CODES, REGIONS_LIEN);
	const aller = (territoires: string[]) => decoder(code(territoires), CODES, REGIONS_LIEN)?.territoires;
	const tries = (territoires: string[]) => CODES.filter((c) => territoires.includes(c));

	it('se décode à l’identique', () => {
		const c = encoder(q, CODES, REGIONS_LIEN);
		expect(c).toMatch(/^[0-9a-f]+$/);
		expect(decoder(c, CODES, REGIONS_LIEN)).toEqual({ version: VERSION, ...q });
	});
	it('écrit les sélections courantes en 14 chiffres : tous, Hexagone, outre-mer', () => {
		expect(code(CODES)).toBe('3' + '9f2c41d7' + '0' + '100a');
		expect(code(HEXAGONE)).toBe('3' + '9f2c41d7' + '1' + '100a');
		expect(code(OUTRE_MER)).toBe('3' + '9f2c41d7' + '2' + '100a');
		for (const t of [CODES, HEXAGONE, OUTRE_MER]) expect(aller(t)).toEqual(tries(t));
	});
	it('écrit des régions entières en 18 chiffres', () => {
		const bretagne = region('BRE').territoires, corse = region('COR').territoires;
		expect(code(bretagne)).toBe('3' + '9f2c41d7' + '3' + '2000' + '100a');
		expect(code([...bretagne, ...OUTRE_MER])).toBe('3' + '9f2c41d7' + '3' + '2004' + '100a');
		expect(code([...region('ARA').territoires, ...corse])).toBe('3' + '9f2c41d7' + '3' + '8800' + '100a');
		for (const t of [bretagne, [...bretagne, ...OUTRE_MER], [...HEXAGONE.filter((c) => !corse.includes(c)), ...OUTRE_MER]]) expect(aller(t)).toEqual(tries(t));
		expect(REGIONS_LIEN).toHaveLength(14);
		expect(REGIONS_LIEN.flat().sort()).toEqual([...CODES].sort());
	});
	it('écrit une sélection à la carte en 41 chiffres, un bit par territoire', () => {
		expect(code(['01'])).toBe('3' + '9f2c41d7' + '4' + '8' + '0'.repeat(26) + '100a');
		// les 96 premiers territoires sont l'Hexagone ; 971 est le 97e
		expect(code([...HEXAGONE, '971'])).toBe('3' + '9f2c41d7' + '4' + 'f'.repeat(24) + '800' + '100a');
		for (const t of [['01'], [...HEXAGONE, '971'], ['2A', '75', '988'], CODES.slice(1)]) expect(aller(t)).toEqual(tries(t));
	});
	it('range les paramètres comme documenté : indice et mode fusionnés, réponses, nombre', () => {
		const params = { indice: 'lieu' as const, reponses: ['nom', 'chefLieu'] as Quizz['params']['reponses'], toutesLesAutres: false, mode: 'saisie' as const, nbQuestions: 255 };
		expect(code(HEXAGONE, params)).toBe('3' + '9f2c41d7' + '1' + 'b' + '6' + 'ff'); // lieu × 3 + saisie = 11
		expect(decoder(code(HEXAGONE, params), CODES, REGIONS_LIEN)?.params).toEqual(params);
		// les 15 combinaisons d'indice et de mode font l'aller-retour
		for (const indice of ['numero', 'nom', 'chefLieu', 'lieu', 'aleatoire'] as const) for (const mode of ['auto', 'qcm', 'saisie'] as const) {
			const p = { ...numeroQcm, indice, mode };
			expect(decoder(code(CODES, p), CODES, REGIONS_LIEN)?.params).toEqual(p);
		}
		expect(code(CODES, { ...PARAMS_QUIZZ, indice: 'aleatoire', mode: 'auto', toutesLesAutres: true, reponses: [], nbQuestions: 10 })).toBe('39f2c41d70c00a');
	});
	it('refuse un code illisible, d’une autre version ou sans territoire', () => {
		const carte = code(['01', '988']), regions = code(region('BRE').territoires), court = code(HEXAGONE);
		const avec = (c: string, i: number, x: string) => c.slice(0, i) + x + c.slice(i + x.length);
		for (const mauvais of [
			'', 'pas-un-code', '3', court.slice(0, -1), court + '0', carte.slice(0, -1), regions + '0',
			avec(court, 0, '4'), // version inconnue
			avec(court, 9, '5'), // forme de sélection inconnue
			avec(regions, 13, '1'), // un bit après la 14e région
			avec(regions, 10, '0000'), // aucune région
			avec(carte, 36, '1'), // un bit après le 107e territoire
			avec(carte, 10, '0'.repeat(27)), // aucun territoire
			avec(court, 10, 'f'), // indice inconnu (15 = 5 × 3 + 0)
			avec(court, 11, '1'), // l'indice (numéro) ne peut pas être la seule réponse attendue
			avec(court, 12, '00') // aucune question
		]) expect(decoder(mauvais, CODES, REGIONS_LIEN), mauvais).toBeNull();
	});
	it('lit toujours les liens de la version 2, deux mots puis du base64url', () => {
		expect(decoder('homard-coquin-Av_______________wAABBAK', CODES, REGIONS_LIEN)).toMatchObject({ version: 2, territoires: HEXAGONE, graine: NOMS.indexOf('homard') * 64 + ADJECTIFS.indexOf('coquin') });
		expect(decoder('homard-inconnu-Av_______________wAABBAK', CODES, REGIONS_LIEN)).toBeNull();
	});
	it('lit toujours les liens de la version 1, tout en base64url', () => {
		// Bretagne (22, 29, 35, 56), indice numéro, QCM, toutes les autres, 10 questions, graine 0xdeadbeef
		const o = new Uint8Array(22);
		o[0] = 1;
		for (const c of ['22', '29', '35', '56']) o[1 + (CODES.indexOf(c) >> 3)] |= 1 << (CODES.indexOf(c) & 7);
		o.set([0 | (1 << 3), 16, 10, 0xde, 0xad, 0xbe, 0xef], 15);
		const v1 = btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
		const lu = decoder(v1, CODES, REGIONS_LIEN)!;
		expect(lu).toMatchObject({ version: 1, territoires: ['22', '29', '35', '56'], graine: 0xdeadbeef });
		expect(genererQuestions(lu, ctx).length).toBeGreaterThan(0);
	});
	it('ne contient ni score ni prénom ; le prénom voyage à part', () => {
		expect(lienDePartage('https://exemple.fr', 'abc', 'Héloïse')).toBe('https://exemple.fr/q/abc?de=H%C3%A9lo%C3%AFse');
		expect(lienDePartage('https://exemple.fr', 'abc', null)).toBe('https://exemple.fr/q/abc');
	});
});

describe('tirage déterministe', () => {
	it('mulberry32 rejoue la même suite pour une même graine', () => {
		const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
		const suite = (h: () => number) => Array.from({ length: 5 }, h);
		const sa = suite(a);
		expect(suite(b)).toEqual(sa);
		expect(suite(c)).not.toEqual(sa);
		expect(sa.every((x) => x >= 0 && x < 1)).toBe(true);
	});
	it('un même code donne exactement les mêmes questions', () => {
		const code = encoder(q, CODES, REGIONS_LIEN);
		const a = genererQuestions(decoder(code, CODES, REGIONS_LIEN)!, ctx);
		const b = genererQuestions(decoder(code, CODES, REGIONS_LIEN)!, ctx);
		expect(b).toEqual(a);
		expect(totalPoints(a)).toBe(q.params.nbQuestions);
		for (const e of a) expect(q.territoires).toContain(e.code);
	});
	it('une autre graine change le tirage', () => {
		const a = genererQuestions(decoder(encoder(q, CODES, REGIONS_LIEN), CODES, REGIONS_LIEN)!, ctx);
		const b = genererQuestions(decoder(encoder({ ...q, graine: 12345 }, CODES, REGIONS_LIEN), CODES, REGIONS_LIEN)!, ctx);
		expect(b).not.toEqual(a);
	});
	it('le mode Auto d’un quizz pose des QCM (et la carte pour le lieu)', () => {
		const ecrans = genererQuestions(decoder(encoder({ ...q, params: { ...q.params, mode: 'auto' } }, CODES, REGIONS_LIEN), CODES, REGIONS_LIEN)!, ctx);
		for (const d of ecrans.flatMap((e) => e.demandes)) expect(d.mode).toBe(d.type === 'lieu' ? 'carte' : 'qcm');
	});
	it('estime la durée à 18 secondes par question', () => {
		expect(dureeEstimee(10)).toBe(3);
		expect(dureeEstimee(1)).toBe(1);
	});
});
