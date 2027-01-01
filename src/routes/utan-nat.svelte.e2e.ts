import { expect, test, type Page } from '@playwright/test';
import { accountButton, countLoads, fromFabMenu, open, swipeAt } from '../../test/e2e';

// Without a connection the app stays as it is, with what is written, instead of giving way to the
// browser's own offline page (#302).

const notice = (page: Page) =>
	page.getByRole('status').getByText('Ingen anslutning. Försök igen när nätet är tillbaka.');
const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const wake = (page: Page) =>
	page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** Opens the page as yesterday, and lets the day pass. */
async function openYesterday(page: Page, path: string) {
	await page.clock.install({ time: Date.now() - 24 * 60 * 60 * 1000 });
	await open(page, path);
	await page.clock.setSystemTime(Date.now());
}

test('a new day without a connection keeps the page, and loads it when the connection is back', async ({
	page,
	context
}) => {
	await openYesterday(page, '/');
	const loads = countLoads(page);
	await context.setOffline(true);
	const asked = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/version.json'));
	await wake(page);
	await asked;
	await expect(tab(page, 'Veckan')).toBeVisible();
	expect(loads()).toBe(0);
	await context.setOffline(false);
	await expect.poll(loads).toBe(1);
	await expect(tab(page, 'Veckan')).toBeVisible();
});

/** Lets the server not answer until `back` is called, while the phone says it is online. */
async function silentServer(page: Page) {
	let silent = true;
	await page.route('**/version.json', (route) => (silent ? route.abort() : route.continue()));
	return () => (silent = false);
}

test('a new day asks the server again when it did not answer', async ({ page }) => {
	await openYesterday(page, '/');
	const loads = countLoads(page);
	const back = await silentServer(page);
	const asked = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/version.json'));
	await wake(page);
	await asked;
	expect(loads()).toBe(0);
	back();
	await page.clock.runFor(10_000);
	await expect.poll(loads).toBe(1);
});

test('a form opened while the server does not answer keeps what is written', async ({ page }) => {
	await openYesterday(page, '/');
	const back = await silentServer(page);
	const asked = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/version.json'));
	await wake(page);
	await asked;
	await fromFabMenu(page, 'Ny rätt');
	const field = page.getByLabel('Länk eller recepttext');
	await field.fill('Halvskriven soppa');
	const loads = countLoads(page);
	back();
	const answered = page.waitForResponse('**/version.json');
	await page.clock.runFor(10_000);
	await (await answered).finished();
	// One more question and answer: a load would have started before it.
	await page.evaluate(() => fetch('/version.json').then((response) => response.text()));
	expect(loads()).toBe(0);
	await expect(field).toHaveValue('Halvskriven soppa');
});

test('a tab without a connection stays and says why, and opens when the connection is back', async ({
	page,
	context
}) => {
	await open(page, '/');
	await context.setOffline(true);
	await tab(page, 'Rätter').click();
	await expect(notice(page)).toBeVisible();
	await expect(page).toHaveURL('/');
	await expect(tab(page, 'Veckan')).toHaveAttribute('aria-current', 'page');

	// A swipe to the next view gives way too, and the page is back in its place.
	// The swipe opens a session of its own to the browser, which then says it is online.
	await page.evaluate(() =>
		Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
	);
	await swipeAt(page, 300, 400, -220);
	await expect(page.locator('.content')).not.toHaveAttribute('data-sliding');
	await expect(page).toHaveURL('/');
	await expect(accountButton(page)).toBeInViewport();

	await context.setOffline(false);
	await page.evaluate(() => Reflect.deleteProperty(navigator, 'onLine'));
	await tab(page, 'Rätter').click();
	await expect(page).toHaveURL('/ratter');
});

test('a form without a connection keeps what is written, and its close button works after', async ({
	page,
	context
}) => {
	await open(page, '/installningar');
	await page.getByRole('link', { name: 'Lägg till person' }).click();
	const name = page.getByRole('textbox', { name: 'Namn' });
	await name.fill('Robin');
	await context.setOffline(true);
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(notice(page)).toBeVisible();
	await expect(name).toHaveValue('Robin');
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page).toHaveURL('/installningar/ny');
	await page.goBack();
	await expect(page).toHaveURL('/installningar/ny');
	await expect(name).toHaveValue('Robin');

	await context.setOffline(false);
	await page.getByRole('link', { name: 'Avbryt' }).click();
	await expect(page).toHaveURL('/installningar');
});
