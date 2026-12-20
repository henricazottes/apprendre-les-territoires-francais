import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CODES, HEXAGONE, OUTRE_MER, REGIONS, TERRITOIRES, TRACES, deTerritoire, existe, libelleType, region } from '#lib/data/index.ts';

describe('données des territoires', () => {
	it('compte 107 territoires : 96 dans l’Hexagone et 11 en outre-mer', () => {
		expect(TERRITOIRES).toHaveLength(107);
		expect(new Set(CODES).size).toBe(107);
		expect(HEXAGONE).toHaveLength(96);
		expect(OUTRE_MER).toEqual(['971', '972', '973', '974', '976', '975', '977', '978', '986', '987', '988']);
	});
	it('renseigne tous les champs de chaque territoire', () => {
		for (const t of TERRITOIRES) {
			expect(t.nom, t.code).toBeTruthy();
			expect(t.chefLieu, t.code).toBeTruthy();
			expect(['Préfecture', 'Chef-lieu']).toContain(t.libelleChefLieu);
			expect(existe(t.code)).toBe(true);
			expect(region(t.region).territoires, t.code).toContain(t.code);
			expect(t.population, t.code).toBeGreaterThan(1000);
			expect(t.resume.length, t.code).toBeGreaterThan(40);
			expect(t.wikipedia, t.code).toMatch(/^https:\/\/fr\.wikipedia\.org\/wiki\//);
			expect(t.photo.fichier, t.code).toBe(`${t.code}.webp`);
			expect(t.photo.source, t.code).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
			expect(t.photo.licence, t.code).toBeTruthy();
		}
	});
	it('embarque une photo par territoire', () => {
		for (const t of TERRITOIRES) expect(fs.existsSync(`static/photos/${t.photo.fichier}`), t.code).toBe(true);
	});
	it('a des voisins réciproques, et aucun en outre-mer', () => {
		for (const t of TERRITOIRES) {
			if (OUTRE_MER.includes(t.code)) expect(t.voisins).toEqual([]);
			for (const v of t.voisins) expect(TERRITOIRES.find((x) => x.code === v)!.voisins, `${t.code}→${v}`).toContain(t.code);
		}
		expect(TERRITOIRES.find((t) => t.code === '2A')!.voisins).toEqual(['2B']);
	});
	it('dit « Chef-lieu » pour les collectivités d’outre-mer', () => {
		for (const c of ['977', '978', '986', '987', '988']) expect(libelleType('chefLieu', c)).toBe('Chef-lieu');
		for (const c of ['35', '971', '976']) expect(libelleType('chefLieu', c)).toBe('Préfecture');
	});
	it('accorde « de » avec le nom', () => {
		expect(deTerritoire('37')).toBe("de l'Indre-et-Loire");
		expect(deTerritoire('29')).toBe('du Finistère');
		expect(deTerritoire('88')).toBe('des Vosges');
		expect(deTerritoire('19')).toBe('de la Corrèze');
		expect(deTerritoire('75')).toBe('de Paris');
	});
});

describe('tracés et régions', () => {
	it('fournit un tracé, une boîte, un centre et un chef-lieu placé pour chaque code', () => {
		for (const c of CODES) {
			const t = TRACES.territoires[c];
			expect(t, c).toBeTruthy();
			expect(t.d.length, c).toBeGreaterThan(10);
			expect(t.bb[2], c).toBeGreaterThan(t.bb[0]);
			expect(t.bb[3], c).toBeGreaterThan(t.bb[1]);
			for (const [x, y] of [t.c, t.pref]) {
				expect(x, c).toBeGreaterThanOrEqual(TRACES.monde[0]);
				expect(x, c).toBeLessThanOrEqual(TRACES.monde[2]);
				expect(y, c).toBeGreaterThanOrEqual(TRACES.monde[1]);
				expect(y, c).toBeLessThanOrEqual(TRACES.monde[3]);
			}
		}
	});
	it('place chaque préfecture de l’Hexagone dans la boîte de son département', () => {
		for (const c of HEXAGONE) {
			const { bb, pref } = TRACES.territoires[c];
			expect(pref[0] >= bb[0] - 1 && pref[0] <= bb[2] + 1 && pref[1] >= bb[1] - 1 && pref[1] <= bb[3] + 1, c).toBe(true);
		}
	});
	it('répartit les 107 territoires dans 13 régions et l’outre-mer', () => {
		expect(REGIONS).toHaveLength(14);
		expect(REGIONS.flatMap((r) => r.territoires).sort()).toEqual([...CODES].sort());
		expect(region('BRE').territoires.sort()).toEqual(['22', '29', '35', '56']);
		expect(region('BRE').voisines.sort()).toEqual(['NOR', 'PDL']);
		expect(region('OM').voisines).toEqual([]);
		for (const r of REGIONS) for (const v of r.voisines) expect(region(v).voisines, `${r.code}→${v}`).toContain(r.code);
	});
});
