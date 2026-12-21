// mapshaper n'a pas de types : seule la fonction utilisée par build-maps.ts est déclarée.
declare module 'mapshaper' {
	const mapshaper: {
		/** Lance des commandes mapshaper sur des fichiers en mémoire ; renvoie les fichiers produits. */
		applyCommands(commandes: string, entrees: Record<string, string>): Promise<Record<string, string | Uint8Array>>;
	};
	export default mapshaper;
}
