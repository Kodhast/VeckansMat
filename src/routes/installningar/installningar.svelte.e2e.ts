import { expect, test, type Page } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import { fromAccountMenu, open, reload, saved } from '../../../test/e2e';

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

// Made-up people only. The tests share one database, so they run in order.
test.describe.configure({ mode: 'serial' });

/** The number a stepper shows, found by the name of its buttons. */
const stepperValue = (page: Page, label: string) =>
	page
		.locator('kh-stepper', { has: page.getByRole('button', { name: `Öka ${label}` }) })
		.locator('output');

test('a person is added with what they do not eat, changed and removed', async ({ page }) => {
	await open(page, '/');
	await fromAccountMenu(page, 'Inställningar');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inställningar');
	await expect(page.locator('a.kh-row', { hasText: 'Kim' })).toHaveCount(0);

	await page.getByRole('link', { name: 'Lägg till person' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ny person');
	// Only spaces passes the browser's check of the required field, and not the server's.
	await page.getByLabel('Namn').fill('  ');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByRole('alert')).toHaveText('Skriv ett namn.');

	await page.getByLabel('Namn').fill('Kim');
	await page.getByLabel('Krav').fill('Äter inte fisk\nTål inte nötter');
	await page.getByRole('button', { name: 'Spara' }).click();
	const kim = page.locator('a.kh-row', { hasText: 'Kim' });
	await expect(kim).toContainText('Äter inte fisk');

	await kim.click();
	await page.getByLabel('Namn').fill('Kim Test');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.locator('a.kh-row', { hasText: 'Kim Test' })).toBeVisible();

	await page.locator('a.kh-row', { hasText: 'Kim Test' }).click();
	// A person is removed for good, so a dialog asks first; Avbryt leaves them.
	await page.getByRole('button', { name: 'Radera Kim Test' }).click();
	const question = page.getByRole('dialog', { name: 'Radera Kim Test?' });
	await question.getByRole('button', { name: 'Avbryt' }).click();
	await expect(question).toBeHidden();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kim Test');
	await page.getByRole('button', { name: 'Radera Kim Test' }).click();
	await question.getByRole('button', { name: 'Radera', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inställningar');
	await expect(page.locator('a.kh-row', { hasText: 'Kim Test' })).toHaveCount(0);
});

test('the rules for every week are saved as they are changed', async ({ page }) => {
	await open(page, '/installningar');
	const rules = page.getByLabel('Skriv som till en person, en regel per rad');
	// Each change is saved on its own, so the test waits for each save before the next change.
	const saving = () => page.waitForResponse((r) => r.url().includes('/settings'));
	await rules.fill('Fisk en gång i veckan.\nVegetariskt på måndagar.');
	let saved = saving();
	await rules.blur();
	await saved;
	saved = saving();
	await page.getByRole('button', { name: 'Öka nya rätter per vecka' }).click();
	await saved;
	saved = saving();
	await page.getByRole('button', { name: '1 extra portion', exact: true }).click();
	await saved;

	await reload(page);
	await expect(rules).toHaveValue('Fisk en gång i veckan.\nVegetariskt på måndagar.');
	await expect(stepperValue(page, 'nya rätter per vecka')).toHaveText('2');
	await expect(page.getByRole('button', { name: '1 extra portion', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test('how often the same dish may come is saved as it is changed', async ({ page }) => {
	await open(page, '/installningar');
	const ordinary = stepperValue(page, 'veckor för vanliga rätter');
	const favourites = stepperValue(page, 'veckor för favoriter');
	await expect(ordinary).toHaveText('4');
	await expect(favourites).toHaveText('2');

	const saving = () => page.waitForResponse((r) => r.url().includes('/settings'));
	let saved = saving();
	await page.getByRole('button', { name: 'Öka veckor för favoriter' }).click();
	await saved;
	await expect(favourites).toHaveText('3');
	// A favourite never waits longer than other dishes.
	saved = saving();
	await page.getByRole('button', { name: 'Öka veckor för favoriter' }).click();
	await saved;
	await expect(page.getByRole('button', { name: 'Öka veckor för favoriter' })).toHaveAttribute(
		'disabled'
	);
	saved = saving();
	await page.getByRole('button', { name: 'Minska veckor för vanliga rätter' }).click();
	await saved;
	await expect(ordinary).toHaveText('3');
	await expect(favourites).toHaveText('3');
	await expect(page.getByText('tidigast efter 3 veckor')).toHaveCount(2);

	await reload(page);
	await expect(ordinary).toHaveText('3');
	await expect(favourites).toHaveText('3');
});

test('chains and a store are chosen for the offers, and fetched at once', async ({ page }) => {
	// Reached from Veckan, as the app's components are then already there (#116).
	await open(page, '/');
	await fromAccountMenu(page, 'Inställningar');

	const lidl = page.getByRole('region', { name: 'Lidl' });
	await lidl.getByRole('switch', { name: 'Lidl' }).click();
	await expect(lidl).toContainText('Samma erbjudanden i alla butiker');
	await expect(page.getByText(/Senast .+: 3 erbjudanden\./)).toBeVisible();

	// Switched on without a store, ICA asks for one. The made-up site stands in for ica.se.
	const ica = page.getByRole('region', { name: 'ICA' });
	await ica.getByRole('switch', { name: 'ICA' }).click();
	await expect(page.getByText('Välj ICA-butik')).toBeVisible();
	const storeSearch = page.getByRole('searchbox', { name: 'Sök på ort eller butik' });
	await expect(storeSearch).toBeInViewport();
	// Rensa empties the search and leaves the finger in it.
	await storeSearch.fill('fel ort');
	await page.getByRole('button', { name: 'Rensa' }).click();
	await expect(storeSearch).toHaveValue('');
	await expect(storeSearch).toBeFocused();
	await page.getByRole('searchbox', { name: 'Sök på ort eller butik' }).fill('exempelby');
	await page.getByRole('searchbox', { name: 'Sök på ort eller butik' }).press('Enter');
	await page.getByRole('button', { name: /ICA Supermarket Exempelby/ }).click();
	await expect(ica).toContainText('ICA Supermarket Exempelby');
	await expect(page.getByText(/Senast .+: 5 erbjudanden\./)).toBeVisible();

	// Coop's page is read in a browser on Cloudflare; here the made-up site answers in its place.
	const coop = page.getByRole('region', { name: 'Coop' });
	await coop.getByRole('switch', { name: 'Coop' }).click();
	await expect(page.getByText('Välj Coop-butik')).toBeVisible();
	await page.getByRole('searchbox', { name: 'Sök på ort eller butik' }).fill('exempelby');
	await page.getByRole('searchbox', { name: 'Sök på ort eller butik' }).press('Enter');
	await page.getByRole('button', { name: /Stora Coop Exempelby/ }).click();
	await expect(coop).toContainText('Stora Coop Exempelby');
	await expect(page.getByText(/Senast .+: 10 erbjudanden\./)).toBeVisible();

	await saved(page);
	await lidl.getByRole('switch', { name: 'Lidl' }).click();
	await expect(page.getByText(/: 7 erbjudanden\./)).toBeVisible();
	await page.getByRole('switch', { name: 'Räkna med medlemspriser' }).click();

	await open(page, '/installningar');
	await expect(ica.getByRole('switch', { name: 'ICA' })).toBeChecked();
	await expect(ica.getByRole('button', { name: 'Byt butik' })).toBeVisible();
	await expect(lidl.getByRole('switch', { name: 'Lidl' })).not.toBeChecked();
	await expect(page.getByRole('switch', { name: 'Räkna med medlemspriser' })).not.toBeChecked();
});

test('the amount can be left out of the list sent as text', async ({ page }) => {
	await open(page, '/installningar');
	const amount = page.getByRole('switch', { name: 'Mängd' });
	const example = page.getByRole('region', { name: 'Så blir en rad' });
	await expect(amount).toBeChecked();
	await expect(example).toContainText('Mjölk\t3 st', { useInnerText: true });
	await amount.click();
	await expect(example).not.toContainText('3 st');
	await reload(page);
	await expect(amount).not.toBeChecked();
	await amount.click();
	await saved(page);
});
