import { expect, type Page } from '@playwright/test';
import territoires from '../../src/lib/data/territoires.json' with { type: 'json' };

type T = { code: string; nom: string; chefLieu: string };
export const TERRITOIRES = territoires as unknown as T[];
export const parCode = (code: string) => TERRITOIRES.find((t) => t.code === code)!;

/** Onboarding complet : écran de démarrage, prénom, modes, installation remise à plus tard. */
export async function onboarding(page: Page, prenom = 'Héloïse') {
	await page.goto('/');
	await page.getByRole('button', { name: 'Démarrer' }).click();
	await saisirProfil(page, prenom);
}

/** Les trois étapes après « Démarrer » ; l'onboarding se termine sur l'accueil. */
export async function saisirProfil(page: Page, prenom: string) {
	await expect(page.getByRole('heading', { name: 'Bienvenue !' })).toBeVisible();
	await page.getByRole('textbox').fill(prenom);
	await page.getByRole('button', { name: 'Continuer' }).click();
	await expect(page.getByRole('heading', { name: `Enchantée, ${prenom} !` })).toBeVisible();
	await page.getByRole('button', { name: 'Continuer' }).click();
	await page.getByRole('button', { name: 'Plus tard' }).click();
	await expect(page.getByRole('heading', { name: 'Apprendre les Territoires Français' })).toBeVisible();
}

/** Règle l'indice sur « Numéro » et le mode sur « QCM » pour rendre les réponses prévisibles. */
export async function reglerParametres(page: Page) {
	await page.getByRole('radio', { name: 'Numéro' }).click();
	await page.getByRole('radio', { name: 'QCM' }).click();
}

/**
 * Répond à l'écran de question affiché (indice = numéro, QCM et carte).
 * `juste` à false donne une mauvaise réponse à chaque question.
 */
export async function repondre(page: Page, juste = true) {
	// l'écran suivant s'affiche après l'enregistrement de la partie : on attend sa question active
	await expect(page.locator('.carte-reponse.active').first()).toBeVisible();
	const code = (await page.locator('.indice .valeur').innerText()).trim();
	const t = parCode(code);
	for (let garde = 0; garde < 4; garde++) {
		const active = page.locator('.carte-reponse.active');
		if (!(await active.count())) break;
		const question = await active.locator('.entete').innerText();
		if (question.includes('Où est-il')) {
			const cible = juste ? code : await autreCode(page, code);
			const tuile = active.locator(`.tuiles-om [data-code="${cible}"]`);
			if (await tuile.count()) await tuile.click();
			else await toucherCarte(page, cible);
			break; // la carte est la dernière question de l'écran
		}
		const bonne = question.includes('nom') ? t.nom : t.chefLieu;
		const options = active.locator('.option');
		if (juste) await options.getByText(bonne, { exact: true }).click();
		else await options.filter({ hasNotText: bonne }).first().click();
	}
	await page.getByRole('button', { name: 'Valider', exact: true }).click();
}

async function autreCode(page: Page, code: string) {
	const active = page.locator('.carte-reponse.active');
	await expect(active.locator('[data-code], [data-codes]').first()).toBeAttached();
	const tuiles = await active.locator('[data-code]').evaluateAll((els) => els.map((e) => e.getAttribute('data-code')!));
	const carte = await active.locator('[data-codes]').evaluateAll((els) => els.flatMap((e) => e.getAttribute('data-codes')!.split(' ')));
	return [...tuiles, ...carte].find((c) => c && c !== code) ?? code;
}

/** Touche un territoire sur la carte de la question (un canvas) : au centre du territoire. */
async function toucherCarte(page: Page, code: string) {
	const carte = page.locator('.carte-reponse.active [data-codes][data-pret="true"]');
	await expect(carte).toBeVisible();
	await carte.scrollIntoViewIfNeeded();
	await expect(async () => {
		const [x, y] = await carte.evaluate((el, c) => (el as HTMLElement & { pointDe: (code: string) => [number, number] }).pointDe(c), code);
		await page.mouse.click(x, y);
		await expect(page.locator('.carte-reponse.active .cadre-carte')).toHaveAttribute('data-choisi', code, { timeout: 1000 });
	}).toPass({ timeout: 10_000 });
}

/** Enchaîne les écrans jusqu'au dernier ; renvoie les numéros des territoires rencontrés, dans l'ordre. */
export async function jouerJusquauBout(page: Page, juste = true) {
	const codes: string[] = [];
	for (;;) {
		await expect(page.locator('.carte-reponse.active').first()).toBeVisible();
		codes.push((await page.locator('.indice .valeur').innerText()).trim());
		await repondre(page, juste);
		const suite = page.getByRole('button', { name: /^(Suivant|Terminer)$/ });
		await expect(suite).toBeEnabled({ timeout: 10_000 });
		const fin = (await suite.innerText()) === 'Terminer';
		await suite.click();
		if (fin) return codes;
	}
}

/** Prend une capture quand la variable CLICHES désigne un dossier (relecture visuelle). */
export async function cliche(page: Page, nom: string) {
	if (process.env.CLICHES) await page.screenshot({ path: `${process.env.CLICHES}/${nom}.png`, fullPage: true });
}
