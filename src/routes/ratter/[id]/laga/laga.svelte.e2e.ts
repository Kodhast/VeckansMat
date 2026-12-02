import { expect, test, type Page } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import { open, reload, saved } from '../../../../../test/e2e';

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

// Each test adds a made-up dish of its own, so nothing here depends on the other tests.
test.describe.configure({ mode: 'serial' });

/** Adds a dish with just a name in Rätter and opens its page. */
async function addDish(page: Page, name: string) {
	await open(page, '/ratter');
	await page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' }).fill(name);
	await page.getByRole('button', { name: `Lägg till ”${name}”` }).click();
	await expect(page.getByText(`${name} är tillagd`)).toBeVisible();
	await page.locator('a.kh-row', { hasText: name }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

const ingredient = (page: Page, text: string) =>
	page.getByRole('checkbox', { name: text, exact: true });

test('a dish is cooked from its page, with portions, ticks and a timer', async ({ page }) => {
	await addDish(page, 'Kycklinggryta');
	await page.getByRole('link', { name: 'Skriv in själv' }).click();
	await page.getByLabel('Portioner').fill('4');
	await page
		.getByLabel('Ingredienser')
		.fill('600 g kycklingfilé\n1 gul lök\n2 dl grädde\nsalt och peppar');
	await page
		.getByLabel('Gör så här')
		.fill('Hacka löken och bryn kycklingen.\n\nHäll på grädden och låt koka i 20 minuter.');
	await page.getByRole('button', { name: 'Spara' }).click();

	await page.getByRole('link', { name: 'Laga maten' }).click();
	await expect(page).toHaveURL(/\/ratter\/\d+\/laga$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kycklinggryta');
	// Nobody is chosen for the made-up weeks, so two eat, as on the shopping list, and the recipe
	// for four is halved.
	await expect(page.getByText('2 portioner')).toBeVisible();
	await expect(ingredient(page, '300 g kycklingfilé')).toBeVisible();
	await expect(ingredient(page, '½ gul lök')).toBeVisible();
	await expect(ingredient(page, 'salt och peppar')).toBeVisible();

	// More portions scale the amounts, for this time only.
	const more = page.getByRole('button', { name: 'Fler portioner' });
	for (let i = 0; i < 4; i++) await more.click();
	await expect(page.getByText('Ändrat från 2.')).toBeVisible();
	await expect(page.getByText('6 portioner')).toBeVisible();
	await expect(ingredient(page, '900 g kycklingfilé')).toBeVisible();
	await expect(ingredient(page, '1 ½ gul lök')).toBeVisible();
	await expect(ingredient(page, '3 dl grädde')).toBeVisible();
	await expect(ingredient(page, 'salt och peppar')).toBeVisible();

	// An ingredient ticked off and a step done stay after a reload, but the portions start over.
	await ingredient(page, '900 g kycklingfilé').click();
	await expect(page.getByText('1 av 4 framme')).toBeVisible();
	await expect(page.getByText('Steg 1 av 2')).toBeVisible();
	await page.getByRole('button', { name: /Hacka löken/ }).click();
	await expect(page.getByRole('button', { name: /Hacka löken/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByText('Steg 2 av 2')).toBeVisible();
	await reload(page);
	await expect(page.getByText('2 portioner')).toBeVisible();
	await expect(page.getByText('1 av 4 framme')).toBeVisible();
	await expect(ingredient(page, '300 g kycklingfilé')).toBeChecked();
	// A ticked ingredient is struck through, as web-ui's check row is when done.
	await expect(
		page
			.locator('.kh-check-row', { has: ingredient(page, '300 g kycklingfilé') })
			.locator('.kh-row__title')
	).toHaveCSS('text-decoration-line', 'line-through');
	await expect(page.getByRole('button', { name: /Hacka löken/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// The step that names a time has a timer, which counts down and says when it is done.
	await page.clock.install();
	await page.getByRole('button', { name: 'Starta 20 min' }).click();
	const timer = page.getByRole('timer');
	await expect(timer).toContainText('20:00 · Steg 2');
	// Drawn as web-ui's snackbar with an icon (Kodhast/android-ui#144), the time in big tabular figures.
	await expect(timer).toHaveClass(/\bkh-snackbar\b/);
	await expect(timer.locator('svg.kh-snackbar__icon')).toHaveCount(1);
	await expect(timer.locator('.kh-text-quantity')).toHaveCSS(
		'font-variant-numeric',
		'tabular-nums'
	);
	const action = timer.locator('.kh-snackbar__action');
	await expect(action).toHaveText('Stoppa');
	await expect(action).toHaveAccessibleName('Stoppa timern för steg 2');
	await page.clock.fastForward(60_000);
	await expect(timer).toContainText('19:00');
	await page.clock.fastForward(19 * 60_000);
	await expect(timer).toContainText('Klart! · Steg 2');
	await expect(page.getByRole('alert')).toHaveText('Timern för steg 2 är klar');
	// Done, it takes the app's tone.
	const tone = (name: string) =>
		timer.evaluate((el, name) => {
			const probe = document.createElement('span');
			probe.style.color = `var(${name})`;
			el.appendChild(probe);
			const color = getComputedStyle(probe).color;
			probe.remove();
			return color;
		}, name);
	await expect(timer).toHaveCSS('background-color', await tone('--kh-primary-container'));
	await expect(timer).toHaveCSS('color', await tone('--kh-on-primary-container'));
	await expect(action).toHaveCSS('color', await tone('--kh-primary'));
	await page.getByRole('button', { name: /^Stäng timern/ }).click();
	await expect(timer).toHaveCount(0);

	// Back leads to the dish.
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL(/\/ratter\/\d+$/);
	await saved(page);
});

test('a dish with just a name shows how to get the recipe, and the guessed ingredients', async ({
	page
}) => {
	// Made up in test/e2e-seed.sql.
	await open(page, '/ratter/4');
	await page.getByRole('link', { name: 'Laga maten' }).click();
	await expect(page.getByText('bara ingredienserna Claude gissade')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Hämta receptet' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Skriv in själv' })).toBeVisible();
	await expect(page.getByText('Gissade · 0 av 2 framme')).toBeVisible();
	await ingredient(page, '1 ½ gula lökar').click();
	await expect(page.getByText('Gissade · 1 av 2 framme')).toBeVisible();
	await expect(page.getByText('Gör så här')).toHaveCount(0);
});
