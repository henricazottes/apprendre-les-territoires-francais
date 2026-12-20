import { defineConfig, devices } from '@playwright/test';

// Les parcours tournent sur le dossier build/ servi comme sur GitHub Pages (service worker compris), en 390 × 844.
export default defineConfig({
	testDir: 'tests/e2e',
	timeout: 60_000,
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		...devices['Pixel 7'],
		viewport: { width: 390, height: 844 },
		locale: 'fr-FR',
		timezoneId: 'Europe/Paris',
		trace: 'retain-on-failure'
	},
	webServer: {
		command: 'npm run build && npm run preview -- 4173',
		url: 'http://localhost:4173',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000
	}
});
