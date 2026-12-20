import { describe, expect, it } from 'vitest';
import { TERRITOIRES, territoire } from '#lib/data/index.ts';
import { chercher, evaluerSaisie, levenshtein, normaliser, normaliserNumero } from '#lib/domain/search.ts';

const juste = (type: 'nom' | 'chefLieu' | 'numero', saisie: string, code: string) => evaluerSaisie(type, saisie, territoire(code), TERRITOIRES);

describe('normalisation', () => {
	it('ignore casse, accents, tirets et apostrophes', () => {
		expect(normaliser("  Côtes-d'Armor ")).toBe('cotes d armor');
		expect(normaliser('SAINT-LÔ')).toBe('saint lo');
	});
	it('lit les numéros comme ils sont tapés', () => {
		expect(normaliserNumero('1')).toBe('01');
		expect(normaliserNumero(' 2a ')).toBe('2A');
		expect(normaliserNumero('974')).toBe('974');
	});
	it('mesure la distance d’édition', () => {
		expect(levenshtein('rennes', 'rennes')).toBe(0);
		expect(levenshtein('renes', 'rennes')).toBe(1);
	});
});

describe('saisie libre', () => {
	it('accepte la bonne réponse sans accents ni majuscules', () => {
		expect(juste('nom', 'finistere', '29').juste).toBe(true);
		expect(juste('chefLieu', 'saint brieuc', '22').juste).toBe(true);
		expect(juste('nom', "cotes d'armor", '22').juste).toBe(true);
	});
	it('tolère une faute de frappe', () => {
		expect(juste('chefLieu', 'Quimpr', '29').juste).toBe(true);
		expect(juste('nom', 'Ile-et-Vilaine', '35').juste).toBe(true);
	});
	it('refuse une réponse trop éloignée et reconnaît le territoire désigné', () => {
		const r = juste('chefLieu', 'Brest', '29');
		expect(r.juste).toBe(false);
		const autre = juste('chefLieu', 'Rennes', '29');
		expect(autre).toEqual({ juste: false, reconnu: '35' });
	});
	it('ne confond pas deux noms voisins', () => {
		expect(juste('nom', 'Loire', '43').juste).toBe(false);
		expect(juste('nom', 'Haute-Loire', '43').juste).toBe(true);
		expect(juste('nom', 'Indre', '37').juste).toBe(false);
		expect(juste('nom', 'Haute-Saône', '71').juste).toBe(false);
	});
	it('compare les numéros exactement, Corse comprise', () => {
		expect(juste('numero', '29', '29')).toEqual({ juste: true, reconnu: '29' });
		expect(juste('numero', '1', '01').juste).toBe(true);
		expect(juste('numero', '2a', '2A').juste).toBe(true);
		expect(juste('numero', '2B', '2A')).toEqual({ juste: false, reconnu: '2B' });
		expect(juste('numero', '22', '29')).toEqual({ juste: false, reconnu: '22' });
	});
	it('accepte les autres noms courants d’un chef-lieu', () => {
		expect(juste('chefLieu', 'Digne', '04').juste).toBe(true);
		expect(juste('chefLieu', 'Évry', '91').juste).toBe(true);
	});
	it('une saisie vide est fausse', () => {
		expect(juste('nom', '   ', '29')).toEqual({ juste: false, reconnu: null });
	});
});

describe('recherche de l’Explorer', () => {
	const codes = (q: string) => chercher(q, TERRITOIRES).map((r) => r.territoire.code);
	it('trouve par numéro, nom et préfecture', () => {
		expect(codes('69')[0]).toBe('69');
		expect(codes('rhone').slice(0, 2)).toEqual(['69', '13']);
		expect(codes('lyon')[0]).toBe('69');
		expect(codes('2a')[0]).toBe('2A');
		expect(codes('971')[0]).toBe('971');
	});
	it('répond dès les premières lettres et surligne la portion trouvée', () => {
		const r = chercher('Rh', TERRITOIRES);
		expect(r[0].territoire.code).toBe('69');
		expect(r[0].surlignage).toEqual([0, 2]);
		expect(r.some((x) => x.territoire.code === '13')).toBe(true);
	});
	it('tolère une faute de frappe', () => {
		expect(codes('finistaire')).toContain('29');
	});
	it('ne renvoie rien pour une recherche vide', () => {
		expect(chercher('  ', TERRITOIRES)).toEqual([]);
	});
});
