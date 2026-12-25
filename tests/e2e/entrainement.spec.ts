import { expect, test } from '@playwright/test';
import { cliche, jouerJusquauBout, onboarding, reglerParametres, repondre } from './outils';

test('onboarding, première région, session et résultats', async ({ page }) => {
	await onboarding(page);
	// L'onboarding mène à l'accueil ; l'entraînement demande alors la première région
	await page.getByRole('link', { name: 'Entraînement' }).click();
	await expect(page.getByRole('heading', { name: 'Par quelle région commencer ?' })).toBeVisible();
	await cliche(page, '2c-premiere-region');

	// Les paramètres se règlent avant de commencer
	await page.goto('/entrainement/parametres');
	await reglerParametres(page);
	await cliche(page, '3-parametres');
	await page.getByRole('link', { name: 'Retour' }).click();
	await page.getByRole('radio', { name: /Bretagne/ }).click();
	await page.getByRole('button', { name: 'Commencer' }).click();

	// Session : 4 départements × 3 réponses = 12 questions
	await expect(page.locator('.compteur')).toHaveText('1/12');
	await expect(page.locator('.indice .type')).toHaveText('Numéro');
	await cliche(page, '4a-question');
	await repondre(page);
	await expect(page.getByRole('button', { name: 'Suivant' })).toBeEnabled({ timeout: 10_000 });
	await expect(page.locator('.carte-reponse.juste')).toHaveCount(3);
	await cliche(page, '4b-correction');
	await page.getByRole('button', { name: 'Suivant' }).click();
	await jouerJusquauBout(page);

	await expect(page.getByRole('heading', { name: 'Bravo !' })).toBeVisible({ timeout: 10_000 });
	await expect(page.locator('.anneau .valeur')).toHaveText('12/12');
	await expect(page.getByRole('table', { name: 'Progression par département' })).toBeVisible();
	await cliche(page, '5-resultats');

	// La progression est enregistrée : 4 départements débloqués, région en cours
	await page.getByRole('link', { name: 'Fermer et revenir à l\'accueil' }).click();
	await cliche(page, '1-accueil');
	await page.getByRole('link', { name: 'Entraînement' }).click();
	await expect(page.locator('.sheet .nombre')).toHaveText('4');
	await expect(page.getByText('Bretagne 4/4')).toBeVisible();
	await cliche(page, '2-histoire');
});

test('une session interrompue se reprend là où elle s’est arrêtée', async ({ page }) => {
	await onboarding(page);
	await page.goto('/entrainement/parametres');
	await reglerParametres(page);
	await page.goto('/entrainement');
	await page.getByRole('radio', { name: /Normandie/ }).click();
	await page.getByRole('button', { name: 'Commencer' }).click();
	await repondre(page);
	await page.getByRole('button', { name: 'Suivant' }).click();
	await expect(page.locator('.compteur')).toHaveText('4/15');

	await page.getByRole('button', { name: 'Quitter la partie' }).click();
	await expect(page.getByRole('heading', { name: "Quitter l'entraînement ?" })).toBeVisible();
	await cliche(page, '4a-bis-quitter');
	await page.getByRole('button', { name: 'Quitter', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Apprendre les Territoires Français' })).toBeVisible();

	// Rechargement complet : la partie est toujours là
	await page.reload();
	await page.getByRole('link', { name: 'Entraînement' }).click();
	await expect(page.getByRole('link', { name: /Reprendre/ })).toContainText('question 4/15');
	await cliche(page, '2-bis-partie-en-cours');
	await page.getByRole('link', { name: /Reprendre/ }).click();
	await expect(page.locator('.compteur')).toHaveText('4/15');
});

test('une question sans réponse demande confirmation, une erreur s’affiche en rouge', async ({ page }) => {
	await onboarding(page);
	await page.goto('/entrainement/parametres');
	await reglerParametres(page);
	await page.goto('/entrainement');
	await page.getByRole('radio', { name: /Corse/ }).click();
	await page.getByRole('button', { name: 'Commencer' }).click();

	await page.getByRole('button', { name: 'Valider', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Une question est sans réponse' })).toBeVisible();
	await cliche(page, '4e-sans-reponse');
	await page.getByRole('button', { name: 'Répondre' }).click();
	await repondre(page, false);
	await expect(page.getByRole('button', { name: 'Suivant' })).toBeEnabled({ timeout: 10_000 });
	await expect(page.locator('.carte-reponse.faux')).toHaveCount(3);
	await expect(page.getByText('Vous avez choisi').first()).toBeVisible();
	await cliche(page, '4b-ter-correction-fausse');
});

test('en passant à la question suivante, sa correction ne s’affiche à aucun moment', async ({ page }) => {
	await onboarding(page);
	await page.goto('/entrainement/parametres');
	await reglerParametres(page);
	await page.goto('/entrainement');
	await page.getByRole('radio', { name: /Bretagne/ }).click();
	await page.getByRole('button', { name: 'Commencer' }).click();
	await repondre(page);
	const suivant = page.getByRole('button', { name: 'Suivant' });
	await expect(suivant).toBeEnabled({ timeout: 10_000 });
	const avant = (await page.locator('.indice .valeur').innerText()).trim();

	// chaque état du DOM est relevé : l'indice de la question suivante ne doit jamais côtoyer une correction
	await page.evaluate((indiceAvant) => {
		const releve = { fuite: false };
		(window as unknown as { releve: typeof releve }).releve = releve;
		new MutationObserver(() => {
			const indice = document.querySelector('.indice .valeur')?.textContent?.trim();
			if (indice && indice !== indiceAvant && document.querySelector('.carte-reponse.juste, .carte-reponse.faux')) releve.fuite = true;
		}).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
	}, avant);
	await suivant.click();
	await expect(page.locator('.carte-reponse.active').first()).toBeVisible();
	await expect(page.locator('.indice .valeur')).not.toHaveText(avant);
	expect(await page.evaluate(() => (window as unknown as { releve: { fuite: boolean } }).releve.fuite)).toBe(false);
});
