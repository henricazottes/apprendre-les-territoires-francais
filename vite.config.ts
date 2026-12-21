import { readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
	define: { __APP_VERSION__: JSON.stringify(version.replace(/\.0$/, '')) },
	plugins: [
		withPwa(
			{
				// repli.html est la page de repli des routes dynamiques (/q/<code>) : le service worker la
				// précache, et scripts/apres-build.ts la copie en 404.html pour GitHub Pages
				adapter: adapter({ fallback: 'repli.html' })
			},
			{
				strategies: 'generateSW',
				maximumFileSizeToCacheInBytes: 3_000_000,
				registerType: 'prompt',
				injectRegister: false,
				manifest: {
					name: 'Apprendre les Territoires Français',
					short_name: 'Territoires',
					description: 'Apprenez les 107 territoires français, hors ligne et sans compte.',
					lang: 'fr',
					start_url: '/',
					scope: '/',
					display: 'standalone',
					orientation: 'portrait',
					theme_color: '#FF5D8F',
					background_color: '#F5F4FA',
					icons: [
						{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
						{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
						{ src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
					]
				},
				generateSW: {
					// tout est précaché : l'app ne fait aucun appel réseau à l'usage
					globPatterns: ['client/**/*.{js,mjs,css,ico,png,svg,webp,woff2,webmanifest}', 'prerendered/**/*.html'],
					cleanupOutdatedCaches: true
				},
				kit: { spa: true, adapterFallback: 'repli.html' }
			}
		)
	],
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'node'
	}
});
