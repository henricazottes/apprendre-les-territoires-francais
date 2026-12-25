import { expect, test } from '@playwright/test';
import { cliche, jouerJusquauBout, onboarding, reglerParametres } from './outils';

test('un quizz créé se joue, se partage par lien et donne les mêmes questions à l’invité', async ({ page, browser }) => {
	await onboarding(page);
	await page.goto('/quizz/parametres');
	await reglerParametres(page);
	await page.getByRole('link', { name: 'Retour' }).click();

	await page.getByRole('button', { name: 'Outre-mer', exact: true }).click();
	await expect(page.locator('.sheet .nombre')).toHaveText('11');
	await cliche(page, '6-quizz');
	await page.getByRole('button', { name: 'Créer' }).click();
	await expect(page.getByRole('heading', { name: 'Quizz prêt !' })).toBeVisible();
	await cliche(page, '6c-quizz-cree');
	// le lien n'est plus affiché : « Partager » le confie au téléphone (ou le copie, sur ordinateur)
	await expect(page.getByRole('button', { name: 'Partager' })).toBeVisible();
	const lien = (await page.locator('.modal .boutons').getAttribute('data-lien'))!;
	// tout l'outre-mer : forme 2, puis indice numéro en QCM (1), toutes les réponses (0)
	expect(lien).toMatch(/\/q\/3[0-9a-f]{8}210[0-9a-f]{2}\?de=H%C3%A9lo%C3%AFse$/);

	await page.getByRole('button', { name: 'Démarrer' }).click();
	await cliche(page, '7a-quizz-question');
	const codes = await jouerJusquauBout(page, false);
	await expect(page.locator('.anneau .valeur')).toContainText('0/');
	await expect(page.getByText('À revoir')).toBeVisible();
	await cliche(page, '8-quizz-fin');
	await expect(page.getByRole('link', { name: 'Nouveau quizz' })).toBeVisible();

	// Le quizz ne touche pas à la progression de l'entraînement
	await page.goto('/profil');
	await expect(page.locator('.compteur .total strong')).toHaveText('0');

	// L'invité ouvre le lien sur un appareil vierge : pas d'onboarding, mêmes territoires dans le même ordre
	const ailleurs = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
	const invite = await ailleurs.newPage();
	await invite.goto(lien);
	await expect(invite.getByRole('heading', { name: 'Héloïse vous défie !' })).toBeVisible();
	await expect(invite.getByText('Outre-mer', { exact: false }).first()).toBeVisible();
	await cliche(invite, '9-quizz-lien');
	await invite.getByRole('button', { name: 'Relever le défi' }).click();
	const codesInvite = await jouerJusquauBout(invite);
	expect(codesInvite).toEqual(codes);
	await expect(invite.getByText("Vous avez relevé le défi d'Héloïse.")).toBeVisible();
	await expect(invite.getByRole('link', { name: "Découvrir l'application" })).toBeVisible();
	await cliche(invite, '9b-quizz-lien-fin');
	await ailleurs.close();
});

test('un lien de quizz abîmé est signalé', async ({ page }) => {
	await page.goto('/q/pas-un-code');
	await expect(page.getByRole('heading', { name: 'Ce lien ne fonctionne pas' })).toBeVisible();
	await cliche(page, '9c-lien-invalide');
	await expect(page.getByRole('link', { name: 'Créer mon propre quizz' })).toBeVisible();
});
