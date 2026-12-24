import { expect, test, type Page } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import { fromFabMenu, open, reload } from '../../../test/e2e';

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

// The made-up data comes from test/e2e-seed.sql. Tests that change it use names of their own,
// that sort after the seeded dishes.

/** The card of a sort on Rätter. */
const card = (page: Page, sort: string) =>
	page.locator('section', { has: page.getByRole('button', { name: new RegExp(`^${sort}`) }) });

test('dishes are listed in a card per sort, by how often they were eaten', async ({ page }) => {
	// A dish not yet sorted by Claude is under Övrigt.
	await open(page, '/ratter');
	const search = page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' });
	await search.fill('Abborre i ugn');
	await page.getByRole('button', { name: 'Lägg till ”Abborre i ugn”' }).click();
	await expect(card(page, 'Övrigt')).toContainText('Abborre i ugn');

	// Claude sorts in the background, so a later load shows the sorts. The stand-in puts soups
	// under Soppor and the rest under Fisk.
	await expect(async () => {
		await open(page, '/ratter');
		await expect(card(page, 'Fisk')).toContainText('Abborre i ugn', { timeout: 1000 });
	}).toPass();
	await expect(card(page, 'Soppor')).toContainText('Linssoppa');
	await expect(card(page, 'Fisk')).not.toContainText('Linssoppa');
	const fish = card(page, 'Fisk').getByRole('link');
	await expect(fish.first()).toContainText('Fiskgratäng');
	await expect(fish.first()).toContainText('2 gånger · senast v. 3 2030');

	await page.getByRole('radio', { name: 'A–Ö' }).click();
	await expect(fish.first()).toContainText('Abborre i ugn');

	// A search shows only the sorts with a match.
	await search.fill('soppa');
	await expect(card(page, 'Soppor')).toBeVisible();
	await expect(card(page, 'Fisk')).toHaveCount(0);
});

test('a folded sort stays folded on the phone', async ({ page }) => {
	// Once Claude has sorted the dishes.
	await expect(async () => {
		await open(page, '/ratter');
		await expect(page.getByRole('button', { name: /^Fisk/ })).toBeVisible({ timeout: 1000 });
	}).toPass();
	const sort = page.getByRole('button', { name: /^Fisk/ });
	await expect(sort).toHaveAttribute('aria-expanded', 'true');
	await sort.click();
	await expect(sort).toHaveAttribute('aria-expanded', 'false');
	await reload(page);
	await expect(page.getByRole('button', { name: /^Fisk/ })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
});

test('a new dish is added with its name and one tap, and can be filled in', async ({ page }) => {
	await open(page, '/ratter');
	const search = page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' });
	await search.fill('Ärtsoppa');
	await page.getByRole('button', { name: 'Lägg till ”Ärtsoppa”' }).click();
	await expect(page.getByText('Ärtsoppa är tillagd')).toBeVisible();
	await expect(search).toHaveValue('');

	await page.locator('a.kh-row', { hasText: 'Ärtsoppa' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ärtsoppa');
	await expect(page.getByText('Rätten har bara ett namn.')).toBeVisible();

	await page.getByRole('link', { name: 'Skriv in själv' }).click();
	await page.getByLabel('Portioner').fill('4');
	await page.getByLabel('Ingredienser').fill('500 g köttfärs\n1 vitkål');
	await page.getByRole('switch', { name: 'Passar till matlådor' }).click();
	await page.getByRole('button', { name: 'Spara' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ärtsoppa');
	await expect(page.getByText('4 portioner')).toBeVisible();
	await expect(page.getByText('Passar till matlådor')).toBeVisible();
	await expect(page.getByText('1 vitkål')).toBeVisible();
});

test('Öppna on the message opens the dish just added, and Rensa empties the search', async ({
	page
}) => {
	await open(page, '/ratter');
	const search = page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' });
	await search.fill('Kålpudding');
	await page.getByRole('button', { name: 'Rensa' }).click();
	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();

	await search.fill('Kålpudding');
	await page.getByRole('button', { name: 'Lägg till ”Kålpudding”' }).click();
	await page.getByRole('button', { name: 'Öppna' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kålpudding');
});

test('the arrows move the order, as in a group of radio buttons', async ({ page }) => {
	await open(page, '/ratter');
	const often = page.getByRole('radio', { name: 'Oftast' });
	await often.focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('radio', { name: 'A–Ö' })).toBeChecked();
	await expect(page.getByRole('radio', { name: 'A–Ö' })).toBeFocused();
});

test('Claude sorts the dishes in the background, and a sort chosen by hand stays', async ({
	page
}) => {
	await open(page, '/ratter');
	// The stand-in for Claude puts soups under Soppor and the rest under Fisk, with potatoes.
	await expect(async () => {
		await open(page, '/ratter/2');
		await expect(page.getByText('Soppor', { exact: true })).toBeVisible({ timeout: 1000 });
	}).toPass();
	await expect(page.getByText('Sort och bas gissade av Claude.')).toBeVisible();

	const search = page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' });
	await open(page, '/ratter');
	await search.fill('Viltgryta');
	await page.getByRole('button', { name: 'Lägg till ”Viltgryta”' }).click();
	await expect(page.getByText('Viltgryta är tillagd')).toBeVisible();
	await expect(async () => {
		await open(page, '/ratter');
		await page.locator('a.kh-row', { hasText: 'Viltgryta' }).click();
		await expect(page.getByText('Potatis', { exact: true })).toBeVisible({ timeout: 1000 });
	}).toPass();

	await page.getByRole('link', { name: 'Redigera' }).click();
	await expect(page.getByText('Claude gissade sort och bas.')).toBeVisible();
	// The guessed sort and base show as chosen, and a tap moves the choice.
	await expect(page.locator('.kh-chip--selected')).toHaveText(['Fisk', 'Potatis']);
	await page.getByText('Kött', { exact: true }).click();
	await page.getByText('Ris', { exact: true }).click();
	await expect(page.locator('.kh-chip--selected')).toHaveText(['Kött', 'Ris']);
	await page.getByRole('button', { name: 'Spara' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Viltgryta');
	await expect(page.getByText('Kött', { exact: true })).toBeVisible();
	await expect(page.getByText('Ris', { exact: true })).toBeVisible();
	await expect(page.getByText('Sort och bas gissade av Claude.')).toHaveCount(0);
});

test('the steps are numbered, the cards fold away, and Spara stays on top', async ({ page }) => {
	await open(page, '/ratter');
	const search = page.getByRole('searchbox', { name: 'Sök eller lägg till rätt' });
	await search.fill('Ugnspannkaka');
	await page.getByRole('button', { name: 'Lägg till ”Ugnspannkaka”' }).click();
	await expect(page.getByText('Ugnspannkaka är tillagd')).toBeVisible();
	await page.locator('a.kh-row', { hasText: 'Ugnspannkaka' }).click();
	await page.getByRole('link', { name: 'Skriv in själv' }).click();

	await page.getByLabel('Ingredienser').fill('3 ägg\n6 dl mjölk');
	await page.getByLabel('Gör så här').fill('Vispa ihop allt.\n\nGrädda i 225 grader.');
	await page.getByLabel('Länk till receptet').scrollIntoViewIfNeeded();
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
	const save = page.getByRole('button', { name: 'Spara' });
	await expect(save).toBeInViewport();
	await save.click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ugnspannkaka');
	await expect(page.locator('ol li')).toHaveText([/^1\s*Vispa ihop allt\.$/, /^2\s*Grädda/]);
	const ingredients = page.getByRole('button', { name: /Ingredienser/ });
	await expect(ingredients).toHaveAttribute('aria-expanded', 'true');
	await ingredients.click();
	await expect(ingredients).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByText('6 dl mjölk')).toBeHidden();
	await ingredients.click();
	await expect(page.getByText('6 dl mjölk')).toBeVisible();
});

test('the weeks with a dish are folded away at first', async ({ page }) => {
	await open(page, '/ratter/1');
	const weeks = page.getByRole('button', { name: /Veckor med rätten/ });
	await expect(weeks).toHaveAttribute('aria-expanded', 'false');
	await expect(page.locator('a.kh-row', { hasText: 'Vecka 3 2030' })).toBeHidden();
	await weeks.click();
	await expect(page.locator('a.kh-row', { hasText: 'Vecka 3 2030' })).toBeVisible();
});

test('a dish cannot take the name of another', async ({ page }) => {
	await open(page, '/ratter/2/redigera');
	await page.getByLabel('Namn').fill('fiskgratäng');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Det finns redan en rätt som heter fiskgratäng.'
	);
});

test('the old weeks show dishes and lines without a dish', async ({ page }) => {
	await open(page, '/veckor');
	await expect(page.getByText('Vecka 3 2030')).toBeVisible();
	await expect(page.getByText('14 – 20 januari')).toBeVisible();
	// Other tests may add weeks of their own, so this looks in the seeded week.
	await expect(page.locator('#vecka-1').getByText('Rester')).toBeVisible();
	await page.getByRole('link', { name: 'Fiskgratäng' }).first().click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fiskgratäng');
});

test('the menu leads to each main view and marks the one shown', async ({ page }) => {
	const menu = page.getByRole('navigation', { name: 'Huvudmeny' });
	await open(page, '/');
	await expect(menu.getByRole('link', { name: 'Veckan' })).toHaveAttribute('aria-current', 'page');
	for (const [label, path] of [
		['Handla', '/handla'],
		['Rätter', '/ratter'],
		['Veckor', '/veckor'],
		['Veckan', '/']
	]) {
		await menu.getByRole('link', { name: label }).click();
		await expect(page).toHaveURL(path);
		await expect(menu.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
	}
});

test('the menu is tapped, not the dish behind it', async ({ page }) => {
	// A short screen puts the dishes behind the menu, as a long list does on the phone.
	await page.setViewportSize({ width: 412, height: 360 });
	for (const [label, path] of [
		['Veckan', '/'],
		['Handla', '/handla'],
		['Veckor', '/veckor']
	]) {
		await open(page, '/ratter');
		const box = await page
			.getByRole('navigation', { name: 'Huvudmeny' })
			.getByRole('link', { name: label })
			.boundingBox();
		await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
		await expect(page).toHaveURL(path);
	}
});

test('the last dish can be scrolled up above the menu and tapped', async ({ page }) => {
	await page.setViewportSize({ width: 412, height: 360 });
	await open(page, '/ratter');
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	const last = page.locator('a.kh-row').last();
	const dish = (await last.boundingBox())!;
	const menu = (await page.getByRole('navigation', { name: 'Huvudmeny' }).boundingBox())!;
	expect(dish.y + dish.height).toBeLessThan(menu.y);
	await page.touchscreen.tap(dish.x + dish.width / 2, dish.y + dish.height / 2);
	await expect(page).toHaveURL(/\/ratter\/\d+$/);
});

test('Ny rätt in the FAB menu opens Nytt recept, from Rätter and from another tab', async ({
	page
}) => {
	await open(page, '/ratter');
	await fromFabMenu(page, 'Ny rätt');
	await expect(page).toHaveURL('/ratter/ny');
	// The menu is the same on every tab (Kodhast/android-ui#144).
	await open(page, '/veckor');
	await fromFabMenu(page, 'Ny rätt');
	await expect(page).toHaveURL('/ratter/ny');
});

test('a favourite has a thumb up in Rätter and on its page', async ({ page }) => {
	await open(page, '/ratter');
	const row = (name: string) => page.locator('a.kh-row', { hasText: name });
	await expect(row('Ostfrallor').getByRole('img', { name: 'Favorit' })).toBeVisible();
	await expect(row('Fiskgratäng').getByRole('img', { name: 'Favorit' })).toHaveCount(0);

	await row('Ostfrallor').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ostfrallor');
	// Inställningar's tests change how many weeks, so the number is not checked here.
	await expect(page.getByText(/^Favorit · får komma efter \d+ veck/)).toBeVisible();
});

test('the cross in Redigera rätt goes back, and not into the form again (#268)', async ({
	page
}) => {
	await open(page, '/ratter');
	await page
		.getByRole('link', { name: /Fiskgratäng/ })
		.first()
		.click();
	await page.getByRole('link', { name: 'Redigera' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Redigera rätt');
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fiskgratäng');
	await page.goBack();
	await expect(page).toHaveURL('/ratter');
});
