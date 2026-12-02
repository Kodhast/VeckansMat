import { expect, test, type Page } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import { accountButton, FAB_CHOICES, fromAccountMenu, fromFabMenu, open } from '../../test/e2e';
import pkg from '../../package.json' with { type: 'json' };

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

test('start page shows the week', async ({ page }) => {
	await page.goto('/');
	// The week is the header's title, and which week it is the line under it.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Vecka \d+$/);
	await expect(page.locator('.kh-header__subtitle')).toHaveText(/^(Den här veckan|Nästa vecka)$/);
	await expect(page.getByRole('heading', { level: 2, name: 'Veckans meny' })).toBeVisible();
});

test('web-ui elements are registered in the browser', async ({ page }) => {
	await open(page, '/');
	expect(await page.evaluate(() => customElements.get('kh-toolbar') !== undefined)).toBe(true);
});

test("the shared icons are drawn from web-ui's icons.svg as a file (#216)", async ({ page }) => {
	await open(page, '/');
	// <use> does not draw from a data: URL in Chrome, so the sprite has to be served as a file.
	const use = page.locator('kh-toolbar svg use').first();
	const href = (await use.getAttribute('href')) ?? '';
	expect(href).toMatch(/icons[^/]*\.svg#calendar$/);
	expect(href.startsWith('data:')).toBe(false);
	expect((await page.request.get(href)).ok()).toBe(true);
	const box = await use.boundingBox();
	expect(box?.width ?? 0).toBeGreaterThan(0);
});

test('health endpoint answers', async ({ request }) => {
	const response = await request.get('/api/health');
	expect(response.ok()).toBe(true);
	expect(await response.json()).toEqual({ status: 'ok', version: pkg.version, database: 'ok' });
});

test('the header shows the version after the name', async ({ page }) => {
	await open(page, '/');
	await expect(page.locator('.kh-header__name')).toHaveText('Veckans mat');
	await expect(page.locator('.kh-header__version')).toHaveText(pkg.version);
	await expect(page.locator('.kh-header__version')).toBeVisible();
});

test('Om Veckans mat has the version and signs the app as a Kodhäst app', async ({ page }) => {
	await open(page, '/');
	await fromAccountMenu(page, 'Om Veckans mat');
	await expect(page).toHaveURL('/om');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Om Veckans mat');
	const main = page.getByRole('main');
	await expect(main).toContainText(`Version ${pkg.version}`);
	await expect(main).toContainText('En kodhäst-app');
	// The mark is decoration; the line reads as its text alone.
	await expect(main.locator('.signature svg')).toHaveAttribute('aria-hidden', 'true');
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL('/');
});

test('the back arrow of Om goes back in the history, or to Veckan without a new step', async ({
	page
}) => {
	await open(page, '/handla');
	await fromAccountMenu(page, 'Om Veckans mat');
	await expect(page).toHaveURL('/om');
	const steps = await page.evaluate(() => history.length);
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL('/handla');
	expect(await page.evaluate(() => history.length)).toBe(steps);

	// Opened by itself, there is nothing to go back to: Veckan replaces the view.
	await open(page, '/om');
	const alone = await page.evaluate(() => history.length);
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL('/');
	expect(await page.evaluate(() => history.length)).toBe(alone);
});

test('every tab has the same FAB menu with three choices (Kodhast/android-ui#144)', async ({
	page
}) => {
	for (const path of ['/', '/handla', '/ratter', '/veckor']) {
		await open(page, path);
		const fab = page.locator('kh-toolbar .kh-toolbar__action');
		await expect(fab).toHaveCount(1);
		await expect(fab).toHaveAttribute('aria-label', 'Lägg till');
		// The FAB is the one filled button on the tab (D-3).
		await assertSinglePrimaryAction(page);

		await fab.click();
		const menu = page.locator('#fab-menu');
		await expect(menu).toHaveClass(/kh-menu--fab/);
		await expect(menu.locator('.kh-menu__item')).toHaveText(FAB_CHOICES);
		for (const item of await menu.locator('.kh-menu__item').all()) {
			await expect(item.locator('svg')).toHaveCount(1);
		}
		// Open, the menu is a window of its own whose one primary action is the close button.
		await expect(menu.getByRole('button', { name: 'Stäng' })).toBeVisible();
		await assertSinglePrimaryAction(page);
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
	}
});

test('Lägg till en vara opens the add sheet in Handla, from any tab', async ({ page }) => {
	await open(page, '/veckor');
	await fromFabMenu(page, 'Lägg till en vara');
	await expect(page).toHaveURL('/handla');
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	await expect(field).toBeVisible();
	await page.getByRole('button', { name: 'Stäng' }).click();
	await expect(field).toHaveCount(0);

	// On Handla itself the sheet opens in place.
	await fromFabMenu(page, 'Lägg till en vara');
	await expect(field).toBeVisible();
	await page.getByRole('button', { name: 'Stäng' }).click();
	await expect(field).toHaveCount(0);
});

test('section headings have the two dots and keep their names', async ({ page }) => {
	await open(page, '/installningar');
	const heading = page.getByRole('heading', { level: 2, name: 'Personer', exact: true });
	await expect(heading).toBeVisible();
	const dots = await heading.evaluate((el) => getComputedStyle(el, '::before').boxShadow);
	expect(dots).not.toBe('none');
});

test('a folding card heading has no dots', async ({ page }) => {
	await open(page, '/ratter');
	const heading = page.locator('.kh-card h2').first();
	await expect(heading).toBeVisible();
	const dots = await heading.evaluate((el) => getComputedStyle(el, '::before').content);
	expect(dots).toBe('none');
});

/** Answers the question to version.json before the page asks it (at most once an hour). */
async function newerVersion(page: Page, version = '99.0.0') {
	await page.route('**/version.json', (route) => route.fulfill({ json: { version } }));
}

test('a new version offers a reload that loads it, with its number', async ({ page }) => {
	await newerVersion(page);
	await open(page, '/');
	await expect(page.getByRole('status')).toContainText('Ny version 99.0.0 finns');
	// The dot after the version in the header, and the line under Om in the menu.
	await expect(page.locator('.kh-header__version')).toHaveAttribute('data-update', '');
	await accountButton(page).click();
	await expect(page.getByRole('menuitem', { name: 'Om Veckans mat' })).toContainText(
		'Ny version 99.0.0 finns'
	);
	await page.keyboard.press('Escape');

	const reload = page.waitForEvent('load');
	await page.getByRole('button', { name: 'Ladda om' }).click();
	await reload;
});

test('without a newer version nothing is said', async ({ page }) => {
	const asked = page.waitForResponse('**/version.json');
	await open(page, '/');
	// The file says the version the app carries.
	expect(await (await asked).json()).toEqual({ version: pkg.version });
	await expect(page.getByText(/Ny version/)).toHaveCount(0);
	await expect(page.locator('.kh-header__version')).not.toHaveAttribute('data-update', '');
	await accountButton(page).click();
	await expect(page.getByRole('menuitem', { name: 'Om Veckans mat' })).not.toContainText(
		'Ny version'
	);
});

test('Om has a row with Ladda om when a newer version is out', async ({ page }) => {
	await newerVersion(page, '99.1.0');
	await open(page, '/');
	// The menu announces it when it has asked; Om, with no header of its own, reads what it found.
	await expect(page.getByRole('status')).toContainText('Ny version 99.1.0 finns');
	await fromAccountMenu(page, 'Om Veckans mat');
	await expect(page).toHaveURL('/om');
	const row = page.getByRole('region', { name: 'Ny version' });
	await expect(row).toContainText('Ny version 99.1.0 finns');
	const reload = page.waitForEvent('load');
	await row.getByRole('button', { name: 'Ladda om' }).click();
	await reload;
});

test('the app loads again when it comes back on another day', async ({ page }) => {
	await page.clock.install({ time: Date.now() - 24 * 60 * 60 * 1000 });
	await open(page, '/');
	let loads = 0;
	page.on('request', (request) => {
		if (request.url().includes('__data.json')) loads++;
	});

	// The same day: nothing to load.
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await page.waitForTimeout(300);
	expect(loads).toBe(0);

	// The next day.
	await page.clock.setSystemTime(Date.now());
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect.poll(() => loads).toBe(1);
});

test("a new version steps aside while web-ui's snackbar shows", async ({ page }) => {
	await newerVersion(page);
	await open(page, '/');
	const notice = page.getByRole('status').getByText('Ny version 99.0.0 finns');
	await expect(notice).toBeVisible();

	// As the undo after a dish is swapped on Veckan.
	await page.evaluate(() =>
		document.body.insertAdjacentHTML(
			'beforeend',
			'<div id="undo" class="kh-snackbar-host"><div class="kh-snackbar">Ångra</div></div>'
		)
	);
	await expect(notice).toBeHidden();
	await page.evaluate(() => document.getElementById('undo')?.remove());
	await expect(notice).toBeVisible();
});
