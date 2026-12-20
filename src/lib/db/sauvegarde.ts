/** Export, import et réinitialisation de la progression. */
import { db, lireProfil, VERSION_SCHEMA } from './schema';
import { normaliser } from '#lib/domain/search.ts';

const TABLES = ['profil', 'reglages', 'caracteristiques', 'reponses', 'sessions', 'enCours'] as const;

export type Sauvegarde = {
	application: 'territoires';
	version: number;
	exporteLe: string;
	tables: Record<(typeof TABLES)[number], unknown[]>;
};

export async function exporter(): Promise<{ nom: string; contenu: string }> {
	const tables = {} as Sauvegarde['tables'];
	for (const t of TABLES) tables[t] = await db.table(t).toArray();
	const profil = await lireProfil();
	const maintenant = new Date();
	const jour = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, '0')}-${String(maintenant.getDate()).padStart(2, '0')}`;
	const prenom = normaliser(profil.prenom).replace(/[^a-z0-9]+/g, '-') || 'moi';
	const sauvegarde: Sauvegarde = { application: 'territoires', version: VERSION_SCHEMA, exporteLe: maintenant.toISOString(), tables };
	return { nom: `progression-${prenom}-${jour}.json`, contenu: JSON.stringify(sauvegarde) };
}

export type Apercu = { sauvegarde: Sauvegarde; exporteLe: Date; appris: number };

/** Lit un fichier d'export. Lève une erreur lisible s'il est illisible ou trop récent. */
export function lireSauvegarde(texte: string): Apercu {
	let s: Sauvegarde;
	try {
		s = JSON.parse(texte);
	} catch {
		throw new Error("Ce fichier n'est pas une progression exportée.");
	}
	if (!s || s.application !== 'territoires' || typeof s.version !== 'number' || !s.tables || !Array.isArray(s.tables.profil)) {
		throw new Error("Ce fichier n'est pas une progression exportée.");
	}
	if (s.version > VERSION_SCHEMA) {
		throw new Error("Ce fichier vient d'une version plus récente de l'application. Mettez l'app à jour, puis réessayez.");
	}
	const profil = s.tables.profil[0] as { apprisUneFois?: string[] } | undefined;
	return { sauvegarde: s, exporteLe: new Date(s.exporteLe), appris: profil?.apprisUneFois?.length ?? 0 };
}

/** L'import remplace tout. */
export async function importer(s: Sauvegarde): Promise<void> {
	await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
		for (const t of TABLES) {
			await db.table(t).clear();
			const lignes = (s.tables[t] ?? []) as Record<string, unknown>[];
			// le journal a une clé automatique : on la laisse se régénérer
			await db.table(t).bulkAdd(t === 'reponses' ? lignes.map(({ id: _id, ...r }) => r) : lignes);
		}
	});
}

export async function reinitialiser(): Promise<void> {
	await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
		for (const t of TABLES) await db.table(t).clear();
	});
}
