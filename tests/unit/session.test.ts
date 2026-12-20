import { describe, expect, it } from 'vitest';
import { CODES, TERRITOIRES, region, territoire, valeur } from '#lib/data/index.ts';
import { appliquerReponse, indexer } from '#lib/domain/learning.ts';
import { leurres, maxQuestions, mulberry32, parametresValides, reponsesParTerritoire, typesDemandes, type Contexte } from '#lib/domain/questions.ts';
import { composerSession, modeDeReponse, noterEcran, prioriser, rangQuestion, totalPoints } from '#lib/domain/session.ts';
import { PARAMS_ENTRAINEMENT, type Caracteristique, type Parametres } from '#lib/domain/types.ts';

const ctx: Contexte = { codes: CODES, voisins: (c) => territoire(c).voisins, valeur };
const BRETAGNE = region('BRE').territoires;
const T0 = new Date('2026-12-01T10:00:00Z');
const base: Parametres = { ...PARAMS_ENTRAINEMENT, nbQuestions: 12 };
const composer = (params: Parametres, caracs: Caracteristique[] = [], graine = 1, perimetre = BRETAGNE) =>
	composerSession({ perimetre, caracs: indexer(caracs), params, maintenant: T0, hasard: mulberry32(graine), ctx });

function carac(code: string, type: Caracteristique['type'], reponses: boolean[]): Caracteristique {
	let c: Caracteristique | undefined;
	reponses.forEach((j, i) => (c = appliquerReponse(c, code, type, j, `s${i}`, new Date(T0.getTime() - 86_400_000 + i * 1000)).carac));
	return c!;
}

describe('paramètres', () => {
	it('« toutes les autres » demande tout sauf l’indice', () => {
		expect(typesDemandes({ ...base, indice: 'numero' }, 'numero').sort()).toEqual(['chefLieu', 'lieu', 'nom']);
		expect(reponsesParTerritoire({ ...base, indice: 'numero' })).toBe(3);
	});
	it('le maximum vaut territoires × réponses attendues', () => {
		const p: Parametres = { ...base, indice: 'numero', toutesLesAutres: false, reponses: ['nom', 'lieu'] };
		expect(maxQuestions(4, p)).toBe(8);
		expect(parametresValides(p)).toBe(true);
	});
});

describe('composition d’une session', () => {
	it('ne dépasse pas le nombre de questions, compté en réponses attendues', () => {
		const ecrans = composer(base);
		expect(totalPoints(ecrans)).toBeLessThanOrEqual(12);
		expect(totalPoints(ecrans)).toBeGreaterThan(0);
		expect(rangQuestion(ecrans, 0)).toBe(1);
		expect(rangQuestion(ecrans, 1)).toBe(1 + ecrans[0].demandes.length);
	});
	it('reste dans le périmètre, sans poser l’indice ni deux fois la même caractéristique', () => {
		const ecrans = composer({ ...base, nbQuestions: 40 });
		const vues = new Set<string>();
		for (const e of ecrans) {
			expect(BRETAGNE).toContain(e.code);
			for (const d of e.demandes) {
				expect(d.type).not.toBe(e.indice);
				expect(vues.has(`${e.code}|${d.type}`)).toBe(false);
				vues.add(`${e.code}|${d.type}`);
			}
		}
	});
	it('n’enchaîne pas deux écrans sur le même territoire', () => {
		const ecrans = composer({ ...base, nbQuestions: 40 }, [], 7);
		for (let i = 1; i < ecrans.length; i++) expect(ecrans[i].code).not.toBe(ecrans[i - 1].code);
	});
	it('fait passer les caractéristiques oubliées en premier', () => {
		const oubliee = carac('56', 'numero', [true, true, true, false]);
		const p: Parametres = { ...base, indice: 'nom', toutesLesAutres: false, reponses: ['numero'], nbQuestions: 1 };
		expect(prioriser(BRETAGNE, indexer([oubliee]), p, T0)[0]).toMatchObject({ code: '56', type: 'numero' });
		const ecrans = composer(p, [oubliee]);
		expect(ecrans).toHaveLength(1);
		expect(ecrans[0].code).toBe('56');
	});
	it('« Réviser mes oubliés » ne pose que les oubliées', () => {
		const oubliee = carac('56', 'numero', [true, true, true, false]);
		const ecrans = composerSession({ perimetre: ['56'], caracs: indexer([oubliee]), params: base, maintenant: T0, hasard: mulberry32(3), ctx, seulementOubliees: true });
		expect(ecrans.flatMap((e) => e.demandes.map((d) => `${e.code}|${d.type}`))).toEqual(['56|numero']);
	});
	it('propose 4 options distinctes au QCM, dont la bonne', () => {
		for (const e of composer({ ...base, mode: 'qcm', nbQuestions: 40 })) {
			for (const d of e.demandes.filter((x) => x.mode === 'qcm')) {
				expect(d.options).toHaveLength(4);
				expect(d.options).toContain(e.code);
				expect(new Set(d.options!.map((o) => valeur(o, d.type))).size).toBe(4);
			}
		}
	});
	it('le lieu se place toujours sur la carte', () => {
		for (const mode of ['auto', 'qcm', 'saisie'] as const) expect(modeDeReponse('lieu', { ...base, mode }, undefined)).toBe('carte');
	});
	it('mode Auto : QCM avant 2 bonnes réponses d’affilée, saisie ensuite', () => {
		expect(modeDeReponse('nom', base, undefined)).toBe('qcm');
		expect(modeDeReponse('nom', base, carac('35', 'nom', [true]))).toBe('qcm');
		expect(modeDeReponse('nom', base, carac('35', 'nom', [true, true]))).toBe('saisie');
		expect(modeDeReponse('nom', base, carac('35', 'nom', [true, true, true]))).toBe('saisie');
		expect(modeDeReponse('nom', { ...base, mode: 'qcm' }, carac('35', 'nom', [true, true, true]))).toBe('qcm');
	});
});

describe('propositions du QCM', () => {
	it('mêle le bon territoire à trois leurres voisins ou de numéros proches', () => {
		const options = leurres('35', 'nom', BRETAGNE, ctx, mulberry32(5));
		expect(options).toHaveLength(4);
		expect(options).toContain('35');
		const i = CODES.indexOf('35');
		const proches = [...territoire('35').voisins, ...[-3, -2, -1, 1, 2, 3].map((d) => CODES[i + d])];
		for (const c of options.filter((o) => o !== '35')) expect(proches).toContain(c);
	});
	it('complète avec les territoires en jeu quand les proches ne suffisent pas', () => {
		const options = leurres('988', 'chefLieu', ['988', '987'], ctx, mulberry32(2));
		expect(options).toHaveLength(4);
		expect(new Set(options.map((o) => valeur(o, 'chefLieu'))).size).toBe(4);
	});
});

describe('notation', () => {
	const ecran = { code: '29', indice: 'chefLieu' as const, demandes: [{ type: 'nom' as const, mode: 'qcm' as const, options: ['29', '22', '35', '56'] }, { type: 'numero' as const, mode: 'saisie' as const }, { type: 'lieu' as const, mode: 'carte' as const }] };
	it('note chaque réponse séparément', () => {
		const n = noterEcran(ecran, ['29', '22', '29'], TERRITOIRES, valeur);
		expect(n.map((x) => x.juste)).toEqual([true, false, true]);
		expect(n[1].reconnu).toBe('22');
	});
	it('une question sans réponse compte comme une erreur', () => {
		expect(noterEcran(ecran, [null, '  ', null], TERRITOIRES, valeur).map((x) => x.juste)).toEqual([false, false, false]);
	});
});
