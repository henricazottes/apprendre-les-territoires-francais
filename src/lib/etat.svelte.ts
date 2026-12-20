/** État partagé de l'app : profil, réglages, messages temporaires, mise à jour disponible. */
import { db, brut, lireProfil, lireReglages, profilVide, reglagesParDefaut } from '#lib/db/schema.ts';
import type { Profil, Reglages } from '#lib/domain/types.ts';

export const etat = $state({
	pret: false,
	profil: profilVide() as Profil,
	reglages: reglagesParDefaut() as Reglages,
	/** Une nouvelle version est téléchargée (affichée dans Réglages seulement) */
	majDisponible: false,
	toast: null as { texte: string; detail?: string } | null
});

/** (Re)lit le profil et les réglages depuis la base. */
export async function charger(): Promise<void> {
	const [profil, reglages] = await Promise.all([lireProfil(), lireReglages()]);
	etat.profil = profil;
	etat.reglages = reglages;
	etat.pret = true;
}

export async function majProfil(patch: Partial<Profil>): Promise<void> {
	const profil = { ...(await lireProfil()), ...brut(patch) };
	await db.profil.put(profil);
	etat.profil = profil;
}

export async function majReglages(patch: Partial<Reglages>): Promise<void> {
	const reglages = { ...(await lireReglages()), ...brut(patch) };
	await db.reglages.put(reglages);
	etat.reglages = reglages;
}

let minuterie: ReturnType<typeof setTimeout> | undefined;
export function toast(texte: string, detail?: string, duree = 3200): void {
	clearTimeout(minuterie);
	etat.toast = { texte, detail };
	minuterie = setTimeout(() => (etat.toast = null), duree);
}

/** L'app tourne-t-elle installée (lancée depuis l'écran d'accueil) ? */
export function estInstallee(): boolean {
	return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** Invite d'installation d'Android, capturée au vol pour l'écran 0e. */
type InviteInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
let invite: InviteInstallation | null = null;
export function ecouterInstallation(): void {
	window.addEventListener('beforeinstallprompt', (e) => {
		e.preventDefault();
		invite = e as InviteInstallation;
	});
}
export async function proposerInstallation(): Promise<void> {
	if (!invite) return;
	const i = invite;
	invite = null;
	try {
		await i.prompt();
		await i.userChoice;
	} catch {
		/* l'invite a été fermée */
	}
}

/** Mise à jour du service worker : posée par le layout, appelée depuis Réglages. */
let appliquer: ((recharger?: boolean) => Promise<void>) | null = null;
export function brancherMiseAJour(fn: (recharger?: boolean) => Promise<void>): void {
	appliquer = fn;
}
export async function mettreAJour(): Promise<void> {
	await appliquer?.(true);
}
