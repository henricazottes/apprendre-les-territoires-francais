import { expect, test } from '@playwright/test';
import { cliche, onboarding } from './outils';

test('la recherche ouvre la fiche d’un territoire sur la carte', async ({ page }) => {
	await onboarding(page);
	await page.goto('/explorer');
	await cliche(page, '1b-explorer');
	await page.getByRole('button', { name: 'Rechercher un territoire' }).click();
	await page.getByRole('textbox', { name: /Rechercher/ }).fill('renn');
	await cliche(page, '1e-recherche');
	await page.getByRole('button', { name: 'Ille-et-Vilaine Rennes' }).click();

	const fiche = page.locator('.fiche');
	await expect(fiche.getByRole('heading', { name: 'Ille-et-Vilaine' })).toBeVisible();
	await expect(fiche).toContainText('Rennes');
	await expect(fiche).toContainText('Bretagne');
	await expect(fiche.locator('img')).toHaveJSProperty('complete', true);
	await page.waitForTimeout(600); // fin du recadrage animé
	await cliche(page, '1d-fiche');
});

test('la carte se dessine et donne ses mesures avec ?perf', async ({ page }) => {
	await onboarding(page);
	await page.goto('/explorer?perf');
	await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	await expect(page.locator('.hud')).toBeVisible();
	await page.getByRole('button', { name: 'Rechercher un territoire' }).click();
	await page.getByRole('textbox', { name: /Rechercher/ }).fill('renn');
	await page.getByRole('button', { name: 'Ille-et-Vilaine Rennes' }).click();
	await expect(page.locator('.fiche').getByRole('heading', { name: 'Ille-et-Vilaine' })).toBeVisible();
	// le recadrage animé est un geste comme un autre : l'encadré en donne les mesures
	await expect(page.locator('.hud')).toContainText(/geste [1-9]\d* ms/);
});

test('« Explorer » retire les boutons de l’accueil, le bouton d’accueil les ramène', async ({ page }) => {
	await onboarding(page);
	await page.goto('/');
	await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	await page.getByRole('button', { name: 'Explorer' }).click();
	await expect(page).toHaveURL(/\/explorer$/);
	await expect(page.getByRole('link', { name: 'Quizz' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Rechercher un territoire' })).toBeVisible();

	await page.getByRole('button', { name: "Retour à l'accueil" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('link', { name: 'Quizz' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Rechercher un territoire' })).toHaveCount(0);
});

test('un lien vers un territoire ouvre la carte centrée sur lui', async ({ page }) => {
	await onboarding(page);
	await page.goto('/explorer?t=974');
	await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Rechercher un territoire' })).toBeVisible();
});

test('l’app installée fonctionne sans connexion', async ({ page, context }) => {
	await onboarding(page);
	// le service worker a fini de mettre l'app en cache quand il devient actif
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	await context.setOffline(true);

	await page.goto('/profil');
	await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible();
	await page.goto('/explorer?t=29');
	// la carte s'ouvre centrée sur le Finistère : un toucher au milieu de la partie visible ouvre sa fiche
	await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	await expect(async () => {
		await page.mouse.click(205, 441);
		await expect(page.locator('.fiche')).toBeVisible({ timeout: 1000 });
	}).toPass();
	await expect(page.locator('.fiche img')).toHaveJSProperty('naturalWidth', 560);
	// une route dynamique passe par la page de repli
	await page.goto('/q/pas-un-code');
	await expect(page.getByRole('heading', { name: 'Ce lien ne fonctionne pas' })).toBeVisible();
});
