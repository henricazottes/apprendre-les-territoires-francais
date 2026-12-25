import { describe, expect, it } from 'vitest';
import { CODES, region, territoire, valeur } from '#lib/data/index.ts';
import { mulberry32, type Contexte } from '#lib/domain/questions.ts';
import { ADJECTIFS, NOMS } from '#lib/domain/mots.ts';
import { decoder, dureeEstimee, encoder, genererQuestions, lienDePartage, NB_GRAINES, VERSION, type Quizz } from '#lib/domain/quiz.ts';
import { totalPoints } from '#lib/domain/session.ts';
import { PARAMS_QUIZZ } from '#lib/domain/types.ts';

const ctx: Contexte = { codes: CODES, voisins: (c) => territoire(c).voisins, valeur };
const q = { territoires: [...region('BRE').territoires, '971', '988'].sort((a, b) => CODES.indexOf(a) - CODES.indexOf(b)), params: { ...PARAMS_QUIZZ, indice: 'numero' as const, mode: 'qcm' as const }, graine: 1234 };

describe('lien de quizz', () => {
	it('se décode à l’identique', () => {
		const code = encoder(q, CODES);
		expect(code).toMatch(/^[a-z]+-[a-z]+-[A-Za-z0-9_-]{24}$/);
		expect(code.startsWith(`${NOMS[19]}-${ADJECTIFS[18]}-`)).toBe(true);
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
		const [nom, adjectif, reste] = [code.split('-')[0], code.split('-')[1], code.split('-').slice(2).join('-')];
		expect(decoder(`${nom}-inconnu-${reste}`, CODES)).toBeNull();
		expect(decoder(reste, CODES)).toBeNull();
		// l'octet de version passe de 2 à 3
		expect(reste.startsWith('Ag')).toBe(true);
		expect(decoder(`${nom}-${adjectif}-Aw${reste.slice(2)}`, CODES)).toBeNull();
		expect(decoder(encoder({ ...q, territoires: [] }, CODES), CODES)).toBeNull();
	});
	it('lit toujours les liens de la version 1, tout en base64url', () => {
		// Bretagne (22, 29, 35, 56), indice numéro, QCM, toutes les autres, 10 questions, graine 0xdeadbeef
		const o = new Uint8Array(22);
		o[0] = 1;
		for (const c of ['22', '29', '35', '56']) o[1 + (CODES.indexOf(c) >> 3)] |= 1 << (CODES.indexOf(c) & 7);
		o.set([0 | (1 << 3), 16, 10, 0xde, 0xad, 0xbe, 0xef], 15);
		const v1 = btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
		const lu = decoder(v1, CODES)!;
		expect(lu).toMatchObject({ version: 1, territoires: ['22', '29', '35', '56'], graine: 0xdeadbeef });
		expect(genererQuestions(lu, ctx).length).toBeGreaterThan(0);
	});
	it('a des listes de mots sans doublon, en minuscules sans accent', () => {
		for (const liste of [NOMS, ADJECTIFS]) {
			expect(liste).toHaveLength(64);
			expect(new Set(liste).size).toBe(64);
			for (const mot of liste) expect(mot).toMatch(/^[a-z]+$/);
		}
		expect(NB_GRAINES).toBe(4096);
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
