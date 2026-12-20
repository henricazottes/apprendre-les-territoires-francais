import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { cliche, jouerJusquauBout, onboarding, reglerParametres, saisirProfil } from './outils';

test('export, réinitialisation puis import de la progression', async ({ page }, info) => {
	await onboarding(page);
	await page.goto('/entrainement/parametres');
	await reglerParametres(page);
	await page.goto('/entrainement');
	await page.getByRole('radio', { name: /Corse/ }).click();
	await page.getByRole('button', { name: 'Commencer' }).click();
	await jouerJusquauBout(page);
	await expect(page.getByRole('heading', { name: 'Bravo !' })).toBeVisible({ timeout: 10_000 });

	// Export : un fichier JSON daté
	await page.goto('/profil/reglages');
	const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter ma progression' }).click()]);
	expect(telechargement.suggestedFilename()).toMatch(/^progression-heloise-\d{4}-\d{2}-\d{2}\.json$/);
	const chemin = info.outputPath(telechargement.suggestedFilename());
	await telechargement.saveAs(chemin);
	const sauvegarde = JSON.parse(await readFile(chemin, 'utf8'));
	expect(sauvegarde.tables.profil[0].prenom).toBe('Héloïse');
	expect(sauvegarde.tables.caracteristiques).toHaveLength(6); // 2 départements × nom, préfecture, lieu

	// Réinitialisation : retour à l'onboarding
	await page.getByRole('button', { name: 'Réinitialiser la progression' }).click();
	await expect(page.getByRole('heading', { name: 'Tout effacer ?' })).toBeVisible();
	await cliche(page, '6c-tout-effacer');
	await page.getByRole('button', { name: 'Tout effacer' }).click();
	await page.getByRole('button', { name: 'Démarrer' }).click();
	await saisirProfil(page, 'Zoé');

	// Import : aperçu du fichier, puis remplacement
	await page.goto('/profil/reglages');
	await page.locator('input[type=file]').setInputFiles(chemin);
	await expect(page.getByRole('heading', { name: 'Remplacer votre progression ?' })).toBeVisible();
	await cliche(page, '6d-import');
	await page.getByRole('button', { name: 'Remplacer' }).click();
	await expect(page.getByText('Progression importée')).toBeVisible();
	await expect(page.getByRole('button', { name: /Prénom/ })).toContainText('Héloïse');
	await page.goto('/entrainement');
	await expect(page.locator('.sheet .nombre')).toHaveText('2');
});

test('un fichier qui n’est pas une sauvegarde est refusé', async ({ page }) => {
	await onboarding(page);
	await page.goto('/profil/reglages');
	await page.locator('input[type=file]').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"bonjour":1}') });
	await expect(page.getByText('Import impossible')).toBeVisible();
});
