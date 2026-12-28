/**
 * Aperçus pour le développement (`npm run dev`) : `?apercu=<nom>` montre un état que l'on
 * n'atteint qu'après des semaines de jeu (couronne, popup du niveau Max). Sans effet dans l'app publiée.
 */
export const apercu = (url: { searchParams: { get(cle: string): string | null } }, nom: string): boolean =>
	import.meta.env.DEV && url.searchParams.get('apercu') === nom;
