import { describe, expect, it } from 'vitest';
import { CODES, region, territoire, valeur } from '#lib/data/index.ts';
import { mulberry32, type Contexte } from '#lib/domain/questions.ts';
import { decoder, dureeEstimee, encoder, genererQuestions, lienDePartage, VERSION, type Quizz } from '#lib/domain/quiz.ts';
import { totalPoints } from '#lib/domain/session.ts';
import { PARAMS_QUIZZ } from '#lib/domain/types.ts';

const ctx: Contexte = { codes: CODES, voisins: (c) => territoire(c).voisins, valeur };
const q = { territoires: [...region('BRE').territoires, '971', '988'].sort((a, b) => CODES.indexOf(a) - CODES.indexOf(b)), params: { ...PARAMS_QUIZZ, indice: 'numero' as const, mode: 'qcm' as const }, graine: 0xdeadbeef };

describe('lien de quizz', () => {
	it('se décode à l’identique', () => {
		const code = encoder(q, CODES);
		expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(code.length).toBeLessThanOrEqual(32);
		expect(decoder(code, CODES)).toEqual({ version: VERSION, ...q });
	});
	it('garde les réponses attendues choisies une à une', () => {
		const params = { ...q.params, toutesLesAutres: false, reponses: ['nom', 'lieu'] as Quizz['params']['reponses'] };
		expect(decoder(encoder({ ...q, params }, CODES), CODES)?.params).toEqual(params);
	});
	it('couvre les 107 territoires', () => {
		expect(decoder(encoder({ ...q, territoires: CODES }, CODES), CODES)?.territoires).toEqual(CODES);
	});
	it('refuse un code illisible, d’une autre version ou sans territoire', () => {
		const code = encoder(q, CODES);
		expect(decoder('', CODES)).toBeNull();
		expect(decoder('pas-un-code', CODES)).toBeNull();
		expect(decoder(code.slice(0, -3), CODES)).toBeNull();
		expect(decoder('!!' + code.slice(2), CODES)).toBeNull();
		// l'octet de version passe de 1 à 2
		expect(decoder('Ag' + code.slice(2), CODES)).toBeNull();
		expect(decoder(encoder({ ...q, territoires: [] }, CODES), CODES)).toBeNull();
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
		const code = encoder(q, CODES);
		const a = genererQuestions(decoder(code, CODES)!, ctx);
		const b = genererQuestions(decoder(code, CODES)!, ctx);
		expect(b).toEqual(a);
		expect(totalPoints(a)).toBe(q.params.nbQuestions);
		for (const e of a) expect(q.territoires).toContain(e.code);
	});
	it('une autre graine change le tirage', () => {
		const a = genererQuestions(decoder(encoder(q, CODES), CODES)!, ctx);
		const b = genererQuestions(decoder(encoder({ ...q, graine: 12345 }, CODES), CODES)!, ctx);
		expect(b).not.toEqual(a);
	});
	it('le mode Auto d’un quizz pose des QCM (et la carte pour le lieu)', () => {
		const ecrans = genererQuestions(decoder(encoder({ ...q, params: { ...q.params, mode: 'auto' } }, CODES), CODES)!, ctx);
		for (const d of ecrans.flatMap((e) => e.demandes)) expect(d.mode).toBe(d.type === 'lieu' ? 'carte' : 'qcm');
	});
	it('estime la durée à 18 secondes par question', () => {
		expect(dureeEstimee(10)).toBe(3);
		expect(dureeEstimee(1)).toBe(1);
	});
});
