import { expect, type Locator, type Page } from '@playwright/test';

// Links point at the made-up recipe site in test/e2e-recipe-site.mjs, which also stands in for
// Claude's API.
export const SITE = 'http://localhost:4174';

/** Waits until every change shown is saved, as before leaving or reloading the page. */
export async function saved(page: Page) {
	await expect(page.locator('html[data-saving]')).toHaveCount(0);
}

/** Opens the page, after what was written is saved, once the app's components have loaded. */
export async function open(page: Page, path: string) {
	await saved(page);
	await page.goto(path);
	await ready(page);
}

/** Loads the page again, after what was written is saved, once the app's components have loaded.
 * Before that a tap reaches no handler, so a test that taps at once can miss it. */
export async function reload(page: Page) {
	await saved(page);
	await page.reload();
	await ready(page);
}

/** Waits until the app's components have loaded, after a load or reload of the page. */
async function ready(page: Page) {
	await expect(page.locator('html[data-ready]')).toHaveCount(1);
}

/** The choices in the FAB menu, the same on every tab, in their order. */
export const FAB_CHOICES = ['Lägg till en vara', 'Ny rätt', 'Föreslå veckan'];

/** Opens the FAB menu beside the tabs and picks a choice in it. */
export async function fromFabMenu(page: Page, choice: string) {
	await page.locator('kh-toolbar').getByRole('button', { name: 'Lägg till', exact: true }).click();
	const menu = page.locator('#fab-menu');
	await menu.getByText(choice, { exact: true }).click();
	// A choice closes the menu, which fades out before it is gone.
	await expect(menu).toBeHidden();
}

/** Reads a recipe from a link or text on Nytt recept. */
export async function read(page: Page, text: string) {
	await page.getByLabel('Länk eller recepttext').fill(text);
	await page.getByRole('button', { name: 'Läs in receptet' }).click();
}

/** Counts from now on how often the page loads its data again. */
export function countLoads(page: Page) {
	let loads = 0;
	page.on('request', (request) => {
		if (request.url().includes('__data.json')) loads++;
	});
	return () => loads;
}

/** Writes a day's dinner on Veckan, and waits until it shows. */
export async function writeDay(page: Page, day: string, text: string) {
	await page.getByRole('button', { name: new RegExp(`^Middag ${day}`) }).click();
	await page.getByRole('textbox', { name: `Middag ${day}` }).fill(text);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: `Middag ${day}: ${text}` })).toBeVisible();
}

/**
 * Moves a finger from x, y by dx, dy in ten steps, as a swipe on a phone, `pause` ms apart, after
 * holding it still for `hold` ms.
 */
export async function swipeAt(
	page: Page,
	x: number,
	y: number,
	dx: number,
	dy = 0,
	pause = 0,
	hold = 0
) {
	const touch = await page.context().newCDPSession(page);
	const at = (step: number) => [{ x: x + (dx * step) / 10, y: y + (dy * step) / 10, id: 1 }];
	await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
	if (hold) await page.waitForTimeout(hold);
	for (let step = 1; step <= 10; step++) {
		if (pause) await page.waitForTimeout(pause);
		await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step) });
	}
	await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await touch.detach();
}

/**
 * Holds a finger still on `from` until the dish lifts (drag.ts), then drags it by dx, dy, or to
 * the middle of `to`, and lets go. Answers how far the page scrolled meanwhile.
 */
export async function holdAndDrag(
	page: Page,
	from: Locator,
	to: Locator | { dx: number; dy: number }
) {
	await from.evaluate((line) => line.scrollIntoView({ block: 'center', behavior: 'instant' }));
	const start = await from.boundingBox();
	if (!start) throw new Error('Nothing to hold');
	const x = start.x + 24;
	const y = start.y + start.height / 2;
	let move = to as { dx: number; dy: number };
	if (!('dx' in to)) {
		const end = await to.boundingBox();
		if (!end) throw new Error('Nowhere to drag to');
		move = { dx: end.x + end.width / 2 - x, dy: end.y + end.height / 2 - y };
	}
	const scrolled = () => page.evaluate(() => window.scrollY);
	const before = await scrolled();
	await swipeAt(page, x, y, move.dx, move.dy, 20, 600);
	return (await scrolled()) - before;
}

/** The account button in the header, which opens the account menu (#174). */
export const accountButton = (page: Page) => page.getByRole('button', { name: /^Konto/ });

/** Goes to a page in the account menu, as Inställningar or Om Veckans mat. */
export async function fromAccountMenu(page: Page, item: 'Inställningar' | 'Om Veckans mat') {
	await accountButton(page).click();
	await page.getByRole('menuitem', { name: item }).click();
}
