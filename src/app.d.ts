/// <reference types="@unplugin-pwa/core/vanillajs" />
/// <reference types="@unplugin-pwa/core/info" />
declare global {
	const __APP_VERSION__: string;
	namespace App {
		interface PageState {
			/** L'Explorer ouvert depuis l'accueil, sans changer de page */
			explorer?: boolean;
		}
	}
}
export {};
