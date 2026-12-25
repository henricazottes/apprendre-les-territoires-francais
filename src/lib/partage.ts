import { toast } from '#lib/etat.svelte.ts';

/**
 * Sur un ordinateur, on colle un lien dans un message : le bouton de partage devient « Copier le lien ».
 * Un ordinateur se reconnaît à son pointeur précis qui survole (souris, pavé tactile) ; un téléphone
 * ou une tablette a le doigt pour pointeur principal.
 */
export const estOrdinateur = (): boolean => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Sur téléphone, partage par la Web Share API ; sur ordinateur ou à défaut, copie du lien avec un message. */
export async function partagerLien(url: string, titre: string, texte: string): Promise<void> {
	if (navigator.share && !estOrdinateur()) {
		try {
			await navigator.share({ title: titre, text: texte, url });
			return;
		} catch (e) {
			if ((e as DOMException).name === 'AbortError') return;
		}
	}
	try {
		await navigator.clipboard.writeText(url);
		toast('Lien copié');
	} catch {
		toast('Impossible de copier le lien', url);
	}
}

/** Propose un fichier au partage, ou le télécharge. */
export async function partagerFichier(nom: string, contenu: string): Promise<void> {
	const fichier = new File([contenu], nom, { type: 'application/json' });
	if (navigator.canShare?.({ files: [fichier] })) {
		try {
			await navigator.share({ files: [fichier], title: nom });
			return;
		} catch (e) {
			if ((e as DOMException).name === 'AbortError') return;
		}
	}
	const url = URL.createObjectURL(fichier);
	const a = document.createElement('a');
	a.href = url;
	a.download = nom;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
