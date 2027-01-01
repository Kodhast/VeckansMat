import { expect, test, type Locator, type Page } from '@playwright/test';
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
	await page.getByRole('textbox', { name: 'Namn' }).fill('  ');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByRole('alert')).toHaveText('Skriv ett namn.');

	await page.getByRole('textbox', { name: 'Namn' }).fill('Kim');
	await page.getByLabel('Krav').fill('Äter inte fisk\nTål inte nötter');
	await page.getByRole('button', { name: 'Spara' }).click();
	const kim = page.locator('a.kh-row', { hasText: 'Kim' });
	await expect(kim).toContainText('Äter inte fisk');

	await kim.click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('Kim Test');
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

/** Goes from Handla to Inställningar, so that there is a view to come back to. */
async function settingsFromHandla(page: Page) {
	await open(page, '/handla');
	await fromAccountMenu(page, 'Inställningar');
	await expect(page).toHaveURL('/installningar');
}

/** The way out of Inställningar leads to Handla, by the arrow and by the phone's back button. */
async function leadsToHandla(page: Page) {
	await expect(page).toHaveURL('/installningar');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inställningar');
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL(/\/handla/);
	await page.goForward();
	await expect(page).toHaveURL('/installningar');
	await page.goBack();
	await expect(page).toHaveURL(/\/handla/);
}

test('leaving a person never leads back to them (#268)', async ({ page }) => {
	const person = (name: string) => page.locator('a.kh-row', { hasText: name });
	const title = page.getByRole('heading', { level: 1 });

	await settingsFromHandla(page);
	await page.getByRole('link', { name: 'Lägg till person' }).click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('Robin');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(person('Robin')).toBeVisible();
	await leadsToHandla(page);

	await settingsFromHandla(page);
	await person('Robin').click();
	await expect(title).toHaveText('Robin');
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await leadsToHandla(page);

	// A save that fails stays on the page, and one tap is still enough to leave it.
	await settingsFromHandla(page);
	await person('Robin').click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('  ');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByRole('alert')).toHaveText('Skriv ett namn.');
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await leadsToHandla(page);

	// Two quick taps are one step back, not two.
	await settingsFromHandla(page);
	await person('Robin').click();
	await expect(title).toHaveText('Robin');
	await page.getByRole('link', { name: 'Avbryt' }).evaluate((x: HTMLElement) => {
		x.click();
		x.click();
	});
	await leadsToHandla(page);

	await settingsFromHandla(page);
	await person('Robin').click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('Robin Prov');
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(person('Robin Prov')).toBeVisible();
	await leadsToHandla(page);

	await settingsFromHandla(page);
	await person('Robin Prov').click();
	await page.getByRole('button', { name: 'Radera Robin Prov' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Radera', exact: true }).click();
	await expect(title).toHaveText('Inställningar');
	await expect(person('Robin Prov')).toHaveCount(0);
	await leadsToHandla(page);
});

test('a save answered after the person is left stays on Inställningar (#268)', async ({ page }) => {
	await settingsFromHandla(page);
	await page.getByRole('link', { name: 'Lägg till person' }).click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('Charlie');
	const answer = Promise.withResolvers<void>();
	await page.route(
		(url) => url.search === '?/save',
		async (route) => {
			await answer.promise;
			await route.continue();
		}
	);
	const sent = page.waitForRequest((request) => request.method() === 'POST');
	await page.getByRole('button', { name: 'Spara' }).click();
	await sent;
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page).toHaveURL('/installningar');
	await expect(page.locator('a.kh-row', { hasText: 'Charlie' })).toHaveCount(0);
	answer.resolve();
	// The list shows what was saved, and the view is not left for the one before it.
	await expect(page.locator('a.kh-row', { hasText: 'Charlie' })).toBeVisible();
	await leadsToHandla(page);
});

test('a save answered while the phone’s back is loading goes back once (#268)', async ({
	page
}) => {
	await settingsFromHandla(page);
	await page.getByRole('link', { name: 'Lägg till person' }).click();
	await page.getByRole('textbox', { name: 'Namn' }).fill('Alex');
	const list = Promise.withResolvers<void>();
	const save = Promise.withResolvers<void>();
	const read = Promise.withResolvers<void>();
	// The list is read before the person is saved, and both are answered late.
	await page.route('**/installningar/__data.json*', async (route) => {
		const response = await route.fetch();
		read.resolve();
		await list.promise;
		await route.fulfill({ response });
	});
	await page.route(
		(url) => url.search === '?/save',
		async (route) => {
			await save.promise;
			await route.continue();
		}
	);
	const sent = page.waitForRequest((request) => request.method() === 'POST');
	await page.getByRole('button', { name: 'Spara' }).click();
	await sent;
	await page.evaluate(() => history.back());
	// Read by now, so the person shows only once the list has loaded again after the save.
	await read.promise;
	const answered = page.waitForResponse((response) => response.request().method() === 'POST');
	save.resolve();
	await (await answered).finished();
	list.resolve();
	await expect(page.locator('a.kh-row', { hasText: 'Alex' })).toBeVisible();
	// The list is fetched again below, and a fetch still under way would fail the next test.
	await page.unrouteAll({ behavior: 'wait' });
	await leadsToHandla(page);
});

test('a person or Inställningar opened by itself leads to Veckan, never out of the app', async ({
	page
}) => {
	const arrow = page.getByRole('link', { name: 'Tillbaka' });
	await open(page, '/installningar/ny');
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page).toHaveURL('/installningar');
	await arrow.click();
	await expect(page).toHaveURL('/');

	await open(page, '/installningar');
	await page.getByRole('link', { name: 'Lägg till person' }).click();
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page).toHaveURL('/installningar');
	await arrow.click();
	await expect(page).toHaveURL('/');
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

test('a setting tapped without a connection is saved when it is back', async ({
	page,
	context
}) => {
	await open(page, '/installningar');
	await expect(stepperValue(page, 'nya rätter per vecka')).toHaveText('2');
	await context.setOffline(true);
	await page.getByRole('button', { name: 'Minska nya rätter per vecka' }).click();
	await expect(page.getByRole('status').getByText('Ingen anslutning.')).toBeVisible();
	const saving = page.waitForResponse((r) => r.url().includes('/settings'));
	await context.setOffline(false);
	await saving;

	await reload(page);
	await expect(stepperValue(page, 'nya rätter per vecka')).toHaveText('1');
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

/** The two lists of what follows with the text, and the example under them. */
const textList = (page: Page) => ({
	used: page.getByRole('list', { name: 'Ska vara med', exact: true }),
	unused: page.getByRole('list', { name: 'Ska inte vara med' }),
	example: page.getByRole('region', { name: 'Så blir en rad' }),
	handle: (name: string) => page.getByRole('button', { name: `Flytta ${name}` })
});

/** The middle of what the locator finds, scrolled into view. */
async function middle(locator: Locator) {
	await locator.scrollIntoViewIfNeeded();
	const box = (await locator.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('the text list’s columns are dragged by a finger into another order', async ({ page }) => {
	await open(page, '/installningar');
	const { used, example, handle } = textList(page);
	await expect(used.getByRole('listitem')).toContainText(['Namn', 'Mängd']);
	await expect(example).toContainText('Mjölk 3 st', { useInnerText: true });

	const from = await middle(handle('Mängd'));
	const scrolled = await page.evaluate(() => window.scrollY);
	const client = await page.context().newCDPSession(page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
		client.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + dx, y: from.y + dy }]
		});
	await touch('touchStart');
	// Sideways and up, which elsewhere swipes to another view or scrolls.
	for (let i = 1; i <= 8; i++) await touch('touchMove', -10 * i, -11 * i);
	await expect(page.locator('.kh-reorder__preview')).toContainText('Mängd');
	await expect(page.locator('.kh-reorder__indicator')).toBeAttached();
	await touch('touchEnd');

	await expect(page.locator('.kh-reorder__preview')).toHaveCount(0);
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);
	await expect(example).toContainText('3 st Mjölk', { useInnerText: true });
	expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
	await expect(page).toHaveURL(/\/installningar$/);
	await reload(page);
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);
});

test('a row let go outside the list stays, and one is moved by the arrow keys', async ({
	page
}) => {
	await open(page, '/installningar');
	const { used, handle } = textList(page);
	const from = await middle(handle('Mängd'));
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x, from.y + 80, { steps: 4 });
	await expect(page.locator('.kh-reorder__indicator')).toBeAttached();
	await page.mouse.move(from.x, 5, { steps: 4 });
	await expect(page.locator('.kh-reorder__indicator')).toHaveCount(0);
	await page.mouse.up();
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);

	await handle('Mängd').press('ArrowDown');
	await expect(used.getByRole('listitem')).toContainText(['Namn', 'Mängd']);
	await expect(handle('Mängd')).toBeFocused();
	await saved(page);
});

test('the amount is taken out of the text list and put back, but not the name', async ({
	page
}) => {
	await open(page, '/installningar');
	const { used, unused, example } = textList(page);
	await expect(unused.getByRole('listitem')).toContainText(['Artikelnummer', 'Pris']);
	await expect(unused).not.toContainText('Mängd');
	await expect(page.getByRole('button', { name: 'Ta bort Namn' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Ta bort Mängd' }).click();
	await expect(unused).toContainText('Mängd');
	await expect(example).not.toContainText('3 st');
	await reload(page);
	await expect(used.getByRole('listitem')).toHaveCount(1);
	await page.getByRole('button', { name: 'Lägg till Mängd' }).click();
	await expect(used.getByRole('listitem')).toContainText(['Namn', 'Mängd']);
	await saved(page);
});

test('two quick moves in the text list keep the last, and a failed save goes back', async ({
	page
}) => {
	await open(page, '/installningar');
	const { used, handle } = textList(page);
	const sent: string[] = [];
	await page.route(/installningar\?\/settings$/, async (route) => {
		sent.push(
			route
				.request()
				.postData()!
				.match(/text,amount|amount,text/)![0]
		);
		// The first is slow, so it would be saved last if both were sent at once.
		if (sent.length === 1) await new Promise((done) => setTimeout(done, 500));
		await route.continue();
	});
	await handle('Mängd').press('ArrowUp');
	await handle('Mängd').press('ArrowDown');
	await handle('Mängd').press('ArrowUp');
	await handle('Mängd').press('ArrowDown');
	await handle('Mängd').press('ArrowUp');
	await saved(page);
	expect(sent.at(-1)).toBe('amount,text');
	await page.unroute(/installningar\?\/settings$/);
	await reload(page);
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);

	await page.route(/installningar\?\/settings$/, (route) => route.abort());
	await handle('Mängd').press('ArrowDown');
	await expect(page.getByRole('alert')).toHaveText('Det gick inte att spara. Försök igen.');
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);
	await page.unroute(/installningar\?\/settings$/);
	await handle('Mängd').press('ArrowDown');
	await expect(page.getByRole('alert')).toHaveCount(0);
	await saved(page);
});

test('a waiting change to the text list is sent when the app is put away, or the one before fails', async ({
	page
}) => {
	await open(page, '/installningar');
	const { used } = textList(page);
	const sent: string[] = [];
	let fail = () => {};
	await page.route(/installningar\?\/settings$/, async (route) => {
		sent.push(route.request().postData()!);
		if (sent.length > 1) return route.continue();
		await new Promise<void>((done) => (fail = done));
		await route.abort();
	});
	await page.getByRole('button', { name: 'Ta bort Mängd' }).click();
	await page.getByRole('button', { name: 'Lägg till Mängd' }).click();
	await expect.poll(() => sent).toHaveLength(1);
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect.poll(() => sent).toHaveLength(2);
	fail();
	await saved(page);
	await expect(page.getByRole('alert')).toHaveCount(0);

	sent.length = 0;
	await reload(page);
	await expect(used.getByRole('listitem')).toContainText(['Namn', 'Mängd']);
	await page.getByRole('button', { name: 'Flytta Mängd' }).press('ArrowUp');
	await page.getByRole('button', { name: 'Flytta Mängd' }).press('ArrowDown');
	await expect.poll(() => sent).toHaveLength(1);
	fail();
	await saved(page);
	expect(sent).toHaveLength(2);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a failed save while a row is dragged leaves no row hanging', async ({ page }) => {
	await open(page, '/installningar');
	const { used, unused, handle } = textList(page);
	const preview = page.locator('.kh-reorder__preview');
	await page.getByRole('button', { name: 'Ta bort Mängd' }).click();
	await saved(page);
	let fail = () => {};
	await page.route(/installningar\?\/settings$/, async (route) => {
		await new Promise<void>((done) => (fail = done));
		await route.abort();
	});
	await page.getByRole('button', { name: 'Lägg till Mängd' }).click();
	const from = await middle(handle('Mängd'));
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x, from.y - 30, { steps: 3 });
	await expect(preview).toContainText('Mängd');
	fail();
	await expect(unused).toContainText('Mängd');
	await expect(preview).toHaveCount(0);
	await page.mouse.up();
	await page.unroute(/installningar\?\/settings$/);

	await page.getByRole('button', { name: 'Lägg till Mängd' }).click();
	await saved(page);
	const again = await middle(handle('Mängd'));
	await page.mouse.move(again.x, again.y);
	await page.mouse.down();
	await page.mouse.move(again.x, again.y - 80, { steps: 3 });
	await page.mouse.up();
	await expect(used.getByRole('listitem')).toContainText(['Mängd', 'Namn']);
	await handle('Mängd').press('ArrowDown');
	await saved(page);
});
