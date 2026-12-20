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

test('l’accueil mène à la carte centrée sur le territoire touché', async ({ page }) => {
	await onboarding(page);
	await page.goto('/');
	await page.locator('a[data-code="974"]').click();
	await expect(page).toHaveURL(/\/explorer\?t=974$/);
	await expect(page.getByRole('heading', { name: '974 · La Réunion' })).toBeVisible();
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
	await page.locator('path.territoire[data-code="29"]').dispatchEvent('click');
	await expect(page.locator('.fiche img')).toHaveJSProperty('naturalWidth', 560);
	// une route dynamique passe par la page de repli
	await page.goto('/q/pas-un-code');
	await expect(page.getByRole('heading', { name: 'Ce lien ne fonctionne pas' })).toBeVisible();
});
