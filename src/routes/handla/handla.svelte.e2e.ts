import { expect, test, type Page } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import {
	countLoads,
	fromFabMenu,
	holdAndDrag,
	open,
	reload,
	saved,
	swipeAt,
	writeDay
} from '../../../test/e2e';
import { shownWeek, swedishToday } from '../../lib/weeks';

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

// Has a Worker of its own in playwright.config.ts, since it writes the same weeks as the tests of
// Veckan. The made-up dishes come from test/e2e-seed.sql.
test.describe.configure({ mode: 'serial' });

test('the week shopping list is made from the dishes and ticked off in the store', async ({
	page
}) => {
	// A week with a dish that has ingredients, and one with just a name.
	await open(page, '/');
	await page.getByRole('button', { name: /^Middag måndag/ }).click();
	await page.getByRole('textbox', { name: 'Middag måndag' }).fill('Fiskgratäng');
	await page.keyboard.press('Enter');
	await page.getByRole('textbox', { name: 'Middag tisdag' }).fill('Pyttipanna i handlaprovet');
	await page.keyboard.press('Enter');
	await expect(
		page.getByRole('button', { name: 'Middag tisdag: Pyttipanna i handlaprovet' })
	).toBeVisible();

	await open(page, '/handla');
	await expect(page.getByText('1 rätt har bara namn')).toBeVisible();
	// Tonal beside the FAB, which is the view's one filled button (D-3, Kodhast/android-ui#144).
	const makeList = page.getByRole('button', { name: 'Gör inköpslistan' });
	await expect(makeList).toHaveClass(/\bkh-btn\b/);
	await expect(makeList).not.toHaveClass(/kh-btn--primary/);
	await assertSinglePrimaryAction(page);
	await makeList.click();

	// Claude's list, under the store's sections in their order, with what is likely at home last.
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		/Frukt och grönt/,
		/Skafferi/,
		/Finns kanske hemma/
	]);
	const onion = page.getByRole('checkbox', { name: 'Gul lök' });
	await expect(onion).toBeVisible();
	// The dishes an item is for are behind its info button.
	await page
		.getByRole('button', { name: 'Till vilka rätter: Till pyttipanna i handlaprovet' })
		.click();
	await expect(page.getByText('Pyttipanna i handlaprovet · gissat')).toBeVisible();
	await page.keyboard.press('Escape');

	// Ticked off, it moves to the basket, which is folded, and stays there after a reload.
	await onion.click();
	const basket = page.getByRole('button', { name: /I korgen/ });
	await expect(basket).toBeVisible();
	await expect(onion).toBeHidden();
	await saved(page);
	await reload(page);
	await page.getByRole('button', { name: /I korgen/ }).click();
	await expect(page.getByRole('checkbox', { name: 'Gul lök' })).toBeChecked();

	// Nothing in the store loads the page again, so nothing on it jumps.
	const loads = countLoads(page);

	// Undo takes it out of the basket again.
	await page.getByRole('checkbox', { name: 'Salt' }).click();
	await page.locator('.kh-snackbar').getByRole('button', { name: 'Ångra' }).click();
	await expect(page.getByRole('checkbox', { name: 'Salt' })).not.toBeChecked();

	// Items written by hand, two in a row from the FAB menu, stay when the list is made again.
	await fromFabMenu(page, 'Lägg till en vara');
	await expect(page).toHaveURL('/handla');
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	await field.fill('Kaffe');
	await page.keyboard.press('Enter');
	await field.fill('Te');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('checkbox', { name: 'Kaffe' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Te' })).toBeVisible();
	await page.getByRole('button', { name: 'Stäng' }).click();
	await expect(field).toHaveCount(0);
	await saved(page);
	expect(loads()).toBe(0);
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('checkbox', { name: 'Kaffe' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Gul lök' })).toBeChecked();
	// Without swiping, as with a mouse, an item written by hand is deleted from its popup, last,
	// after the dialog: Avbryt keeps it, Radera deletes it (android-ui #140).
	await page.getByRole('button', { name: 'Mer om Te' }).click();
	await page.getByRole('button', { name: 'Radera Te' }).click();
	const dialog = page.getByRole('dialog', { name: 'Radera Te?' });
	await dialog.getByRole('button', { name: 'Avbryt' }).click();
	await expect(page.getByRole('checkbox', { name: 'Te' })).toBeVisible();
	await page.getByRole('button', { name: 'Mer om Te' }).click();
	await page.getByRole('button', { name: 'Radera Te' }).click();
	await dialog.getByRole('button', { name: 'Radera' }).click();
	await expect(page.getByRole('checkbox', { name: 'Te' })).toHaveCount(0);
	// After a Radera, Escape on the next one keeps it: the dialog's last answer is not reused.
	await page.getByRole('button', { name: 'Mer om Kaffe' }).click();
	await page.getByRole('button', { name: 'Radera Kaffe' }).click();
	await expect(page.getByRole('dialog', { name: 'Radera Kaffe?' })).toBeVisible();
	await page.keyboard.press('Escape');
	await saved(page);
	await expect(page.getByRole('checkbox', { name: 'Kaffe' })).toBeVisible();
});

test('an amount is changed by hand, and stays when the list is made again', async ({ page }) => {
	await open(page, '/handla');
	const loads = countLoads(page);
	const amount = page.getByRole('button', { name: 'Ändra mängd: Till fiskgratäng' });
	await expect(amount).toHaveText('1 st');

	// A tap on the amount opens the sheet and leaves the item unticked.
	await amount.click();
	const sheet = page.getByRole('dialog', { name: 'Ändra varan' });
	await expect(sheet.getByText('Claude räknade 1 st')).toBeVisible();
	await expect(sheet.getByRole('button', { name: 'Mindre' })).toBeDisabled();
	await sheet.getByRole('button', { name: 'Mer' }).click();
	await expect(sheet.getByRole('textbox', { name: 'Mängd' })).toHaveValue('2 st');
	await sheet.getByRole('button', { name: 'Spara' }).click();
	await expect(sheet).toBeHidden();
	await expect(amount).toHaveText('2 st');
	await expect(amount).toHaveClass(/edited/);
	await expect(page.getByRole('checkbox', { name: 'Till fiskgratäng' })).not.toBeChecked();

	// An item without an amount gets one written in.
	await page.getByRole('button', { name: 'Ändra mängd: Salt' }).click();
	await page.getByRole('textbox', { name: 'Mängd' }).fill('1 paket');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Ändra mängd: Salt' })).toHaveText('1 paket');
	await saved(page);
	expect(loads()).toBe(0);

	// The popup says what Claude worked out.
	await page.getByRole('button', { name: 'Till vilka rätter: Till fiskgratäng' }).click();
	await expect(page.getByText('Ändrad för hand. Claude räknade 1 st.')).toBeVisible();
	await page.keyboard.press('Escape');

	// Made again, the changed items stay as they are, and Claude's are not added beside them.
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Claude gör listan' })).toBeHidden();
	await expect(amount).toHaveText('2 st');
	await expect(page.getByRole('checkbox', { name: 'Till fiskgratäng' })).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: 'Salt' })).toHaveCount(1);

	// And back to what Claude worked out.
	await amount.click();
	await sheet.getByRole('button', { name: 'Som Claude räknade' }).click();
	await expect(amount).toHaveText('1 st');
	await saved(page);
	await reload(page);
	await expect(page.getByRole('button', { name: 'Ändra mängd: Till fiskgratäng' })).toHaveText(
		'1 st'
	);
	await expect(page.getByRole('button', { name: 'Ändra mängd: Salt' })).toHaveText('1 paket');
});

test('a text is changed by hand, and stays when the list is made again', async ({ page }) => {
	await open(page, '/handla');
	const loads = countLoads(page);

	// Ändra in the popup opens the sheet at the text, and leaves the item unticked.
	await page.getByRole('button', { name: /^(Till vilka rätter: |Mer om )Salt$/ }).click();
	await page.getByRole('button', { name: 'Ändra Salt', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Ändra varan' });
	const text = sheet.getByRole('textbox', { name: 'Vara' });
	await expect(text).toBeFocused();
	await text.fill('Flingsalt');
	await sheet.getByRole('button', { name: 'Spara' }).click();
	await expect(sheet).toBeHidden();
	const flakes = page.getByRole('checkbox', { name: 'Flingsalt' });
	await expect(flakes).not.toBeChecked();
	await expect(page.getByRole('img', { name: 'ändrad för hand' })).toHaveCount(1);
	await saved(page);
	expect(loads()).toBe(0);

	// The popup says what Claude wrote.
	await page.getByRole('button', { name: /^(Till vilka rätter: |Mer om )Flingsalt$/ }).click();
	await expect(page.getByText(/Claude skrev Salt\./)).toBeVisible();
	await page.keyboard.press('Escape');

	// Made again, the changed item stays, and Claude's Salt is not added beside it.
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Claude gör listan' })).toBeHidden();
	await expect(flakes).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: 'Salt', exact: true })).toHaveCount(0);

	// And back to what Claude wrote, from the amount.
	await page.getByRole('button', { name: 'Ändra mängd: Flingsalt' }).click();
	await expect(sheet.getByRole('textbox', { name: 'Mängd' })).toBeFocused();
	await sheet.getByRole('button', { name: 'Som Claude skrev' }).click();
	await expect(page.getByRole('checkbox', { name: 'Salt', exact: true })).toBeVisible();
	await saved(page);
	await reload(page);
	await expect(page.getByRole('checkbox', { name: 'Salt', exact: true })).toBeVisible();
	await expect(flakes).toHaveCount(0);
});

/**
 * Swipes the row of an item to the left with a finger, over `share` of its width; `pause` between
 * the moves makes it slow, since a quick flick takes the row away however short it is.
 */
async function swipe(page: Page, text: string, share: number, pause = 0) {
	const row = page.locator('li', { has: page.getByRole('checkbox', { name: text }) });
	const box = (await row.boundingBox())!;
	await swipeAt(page, box.x + box.width - 90, box.y + box.height / 2, -box.width * share, 0, pause);
}

test('any item is swiped to the left, and the dialog deletes it for good', async ({ page }) => {
	await open(page, '/handla');
	const item = page.getByRole('checkbox', { name: 'Till fiskgratäng' });
	await expect(item).toBeVisible();

	// A short, slow swipe leaves it, and does not tick it either.
	await swipe(page, 'Till fiskgratäng', 0.25, 40);
	await expect(item).toBeVisible();
	await expect(item).not.toBeChecked();
	// And the next tap still ticks it.
	await item.click();
	await expect(item).toBeHidden();
	await page.locator('.kh-snackbar').getByRole('button', { name: 'Ångra' }).click();
	await expect(item).toBeVisible();

	// A long one asks first, and stays on Handla rather than going to the next view (#105).
	// Avbryt keeps the item with its dishes; Radera deletes it for good (android-ui #140).
	const dialog = page.getByRole('dialog', { name: 'Radera Till fiskgratäng?' });
	await swipe(page, 'Till fiskgratäng', 0.7);
	await expect(page).toHaveURL(/\/handla$/);
	await dialog.getByRole('button', { name: 'Avbryt' }).click();
	await expect(item).toBeVisible();
	await page.getByRole('button', { name: 'Till vilka rätter: Till fiskgratäng' }).click();
	await expect(page.getByText('Fiskgratäng', { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	await swipe(page, 'Till fiskgratäng', 0.7);
	await dialog.getByRole('button', { name: 'Radera' }).click();
	await expect(item).toHaveCount(0);
	await saved(page);
	await reload(page);
	await expect(page.getByRole('checkbox', { name: 'Till fiskgratäng' })).toHaveCount(0);

	// To the right a row is the page's, and goes back to Veckan (#105).
	const row = (await page.locator('kh-swipe').first().boundingBox())!;
	// From the text, as a finger on the check ticks it rather than swiping.
	await swipeAt(page, row.x + 100, row.y + row.height / 2, 200);
	await expect(page).toHaveURL(/\/$/);
});

test('a folded section stays folded on the phone', async ({ page }) => {
	await open(page, '/handla');
	const section = page.getByRole('button', { name: /Skafferi/ });
	await expect(section).toHaveAttribute('aria-expanded', 'true');
	await section.click();
	await expect(section).toHaveAttribute('aria-expanded', 'false');
	await reload(page);
	await expect(page.getByRole('button', { name: /Skafferi/ })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	await page.getByRole('button', { name: /Skafferi/ }).click();
});

test('the guessed ingredients are written into the dish', async ({ page }) => {
	await open(page, '/ratter');
	await page.getByRole('link', { name: /Pyttipanna i handlaprovet/ }).click();
	await expect(page.getByText('Claude har gissat ingredienserna till inköpslistan.')).toBeVisible();
	await expect(page.getByText('500 g potatis')).toBeVisible();
});

test('a list made before the week changed offers to be updated', async ({ page }) => {
	await open(page, '/');
	await writeDay(page, 'onsdag', 'Linsgryta i handlaprovet');

	await open(page, '/handla');
	const changed = page.getByRole('heading', { name: 'Veckan har ändrats' });
	await expect(changed).toBeVisible();
	await page.getByRole('button', { name: 'Inte nu' }).click();
	await expect(changed).toHaveCount(0);

	await saved(page);
	await reload(page);
	// Tonal beside the FAB, and Inte nu as before (D-3).
	const update = page.getByRole('button', { name: 'Uppdatera listan' });
	await expect(update).not.toHaveClass(/kh-btn--primary/);
	await expect(page.getByRole('button', { name: 'Inte nu' })).toHaveClass(/kh-btn--text/);
	await assertSinglePrimaryAction(page);
	await update.click();
	await expect(changed).toHaveCount(0);
	await expect(page.getByRole('checkbox', { name: 'Till linsgryta i handlaprovet' })).toBeVisible();
});

test('a dish moved to another day leaves the list as it is (#212)', async ({ page }) => {
	await open(page, '/');
	await holdAndDrag(
		page,
		page.getByRole('button', { name: 'Middag onsdag: Linsgryta i handlaprovet' }),
		page.getByRole('button', { name: /^Middag måndag:/ })
	);
	await expect(
		page.getByRole('button', { name: 'Middag måndag: Linsgryta i handlaprovet' })
	).toBeVisible();
	await open(page, '/handla');
	await expect(page.getByRole('checkbox', { name: 'Till linsgryta i handlaprovet' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Veckan har ändrats' })).toHaveCount(0);
});

test('a list being made for one week leaves the other week alone', async ({ page }) => {
	await open(page, '/handla');
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/handla?/make', async (route) => {
		await held;
		await route.continue();
	});
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	const status = page.getByRole('status').filter({ hasText: 'Claude gör listan' });
	await expect(status).toBeVisible();

	// To whichever week is not shown.
	await page.locator('.week-nav a.kh-icon-btn').click();
	await expect(page).toHaveURL(/vecka=/);
	await expect(status).toBeHidden();
	release();
});

test('the list is made once what was ticked off is saved', async ({ page }) => {
	await open(page, '/handla');
	const sent: string[] = [];
	await page.route(/handla\?\/(check|make)$/, async (route) => {
		const action = route.request().url().split('?/')[1];
		if (action === 'check') await new Promise((done) => setTimeout(done, 500));
		const response = await route.fetch();
		sent.push(action);
		await route.fulfill({ response });
	});
	const item = page.getByRole('checkbox', { name: 'Kaffe' });
	await item.click();
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Claude gör listan' })).toBeVisible();
	await expect.poll(() => sent).toEqual(['check', 'make']);

	// Not made at all when it could not be saved.
	await page.route(/handla\?\/check$/, async (route) => {
		await new Promise((done) => setTimeout(done, 300));
		await route.abort();
	});
	await page.getByRole('button', { name: 'I korgen' }).click();
	await item.click();
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('alert')).toContainText('Det gick inte att spara');
	await expect(item).toBeChecked();
	expect(sent).toEqual(['check', 'make']);

	// Taken out again, as the tests after this one find it.
	await page.unrouteAll();
	await item.click();
	await expect(item).not.toBeChecked();
	await saved(page);
});

test('without a connection making the list keeps the page, and loads when it is back', async ({
	page,
	context
}) => {
	await open(page, '/handla');
	const make = page.getByRole('button', { name: 'Gör om listan från veckan' });
	const item = page.getByRole('checkbox', { name: 'Kaffe' });
	await expect(item).toBeVisible();

	// None from the start: it says so, and the list stays.
	await context.setOffline(true);
	await make.click();
	await expect(page.getByRole('alert')).toContainText('Kontrollera nätet');
	await expect(item).toBeVisible();
	const loaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await context.setOffline(false);
	await loaded;
	// Still told, until it is tried again.
	await expect(page.getByRole('alert')).toBeVisible();

	// Gone once the list is made: it shows when the connection is back.
	await page.route('**/handla?/make', async (route) => {
		const response = await route.fetch();
		await context.setOffline(true);
		await route.fulfill({ response });
	});
	const asked = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/version.json'));
	await make.click();
	await asked;
	await expect(page.getByRole('status').filter({ hasText: 'Claude gör listan' })).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	await context.setOffline(false);
	await expect(item).toBeVisible();
});

test('an amount changed by hand asks when a new dish needs the item too', async ({ page }) => {
	// The week the app does not open on, which no other test makes a list for.
	const shown = shownWeek(null, swedishToday());
	const week = shown.weekStart === shown.thisWeek ? shown.nextWeek : shown.thisWeek;
	await open(page, `/?vecka=${week}`);
	await writeDay(page, 'måndag', 'Purjolökssoppa');
	await page.keyboard.press('Escape');

	await open(page, `/handla?vecka=${week}`);
	await page.getByRole('button', { name: 'Gör inköpslistan' }).click();
	const amount = page.getByRole('button', { name: 'Ändra mängd: Purjolök' });
	await expect(amount).toHaveText('1 st');
	await amount.click();
	const sheet = page.getByRole('dialog', { name: 'Ändra varan' });
	await sheet.getByRole('textbox', { name: 'Mängd' }).fill('3 st');
	await sheet.getByRole('button', { name: 'Spara' }).click();
	await expect(amount).toHaveText('3 st');

	// A fish gratin on Tuesday needs leeks too, and the list is made again.
	await open(page, `/?vecka=${week}`);
	await writeDay(page, 'tisdag', 'Fiskgratäng');
	await page.keyboard.press('Escape');
	await open(page, `/handla?vecka=${week}`);
	await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Claude gör listan' })).toBeHidden();

	// One leek item, the household's amount, and the question.
	await expect(page.getByRole('checkbox', { name: 'Purjolök', exact: true })).toHaveCount(1);
	await expect(amount).toHaveText('3 st');
	await expect(page.getByText('Ny rätt · Claude räknar 2 st')).toBeVisible();
	const notice = page.getByText('1 vara du ändrat har fått ändrade rätter');
	await expect(notice).toBeVisible();

	// The notice is closed for the week, also when the page is loaded again.
	await page.getByRole('button', { name: 'Stäng' }).click();
	await expect(notice).toBeHidden();
	await reload(page);
	await expect(page.getByText('Ny rätt · Claude räknar 2 st')).toBeVisible();
	await expect(notice).toBeHidden();

	// Taking Claude's asks no more.
	await amount.click();
	await expect(sheet.getByText('En ny rätt behöver den här varan')).toBeVisible();
	await sheet.getByRole('button', { name: 'Ta Claudes 2 st' }).click();
	await expect(amount).toHaveText('2 st');
	await expect(page.getByText('Ny rätt · Claude räknar 2 st')).toBeHidden();
	await saved(page);
	await reload(page);
	await expect(amount).toHaveText('2 st');
	await expect(page.getByText(/Claude räknar/)).toHaveCount(0);
});

/** Goes to the review of the list from Handla, with the phone's share sheet stood in for. */
async function review(page: Page, share: 'shares' | 'is closed' | 'is missing' = 'shares') {
	await page.addInitScript((share) => {
		const sent: string[] = [];
		Object.assign(window, { sent });
		Object.defineProperty(navigator, 'share', {
			value:
				share === 'is missing'
					? undefined
					: async ({ text }: ShareData) => {
							if (share === 'is closed') throw new DOMException('Closed', 'AbortError');
							sent.push(text!);
						}
		});
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText: async (text: string) => void sent.push(text) }
		});
	}, share);
	await open(page, '/handla');
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gå igenom listan');
}
const sentTexts = (page: Page) =>
	page.evaluate(() => (window as unknown as { sent: string[] }).sent);
const send = (page: Page) => page.getByRole('button', { name: 'Klar, skicka listan' }).click();
const inReview = (page: Page, text: string) =>
	page.getByRole('listitem').filter({ has: page.getByText(text, { exact: true }) });

test('the list is gone through, and what is changed is on Handla too', async ({ page }) => {
	await review(page);
	const loads = countLoads(page);

	// Two added in a row, without leaving the field.
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	await field.fill('Blåbär');
	await page.keyboard.press('Enter');
	await field.fill('Havregryn');
	await page.keyboard.press('Enter');
	await expect(field).toBeFocused();
	await expect(inReview(page, 'Havregryn')).toBeVisible();

	// An amount is written in the sheet, then stepped by quick taps, of which the last counts.
	const amount = page.getByRole('button', { name: 'Ändra mängd: Blåbär' });
	await expect(amount).toHaveText('+ mängd');
	await amount.click();
	await page.getByRole('textbox', { name: 'Mängd' }).fill('1 st');
	await page.keyboard.press('Enter');
	await expect(amount).toHaveText('1 st');
	await expect(page.getByRole('button', { name: 'Mindre: Blåbär' })).toBeDisabled();
	const more = page.getByRole('button', { name: 'Mer: Blåbär' });
	for (let i = 0; i < 5; i++) await more.click();
	await expect(amount).toHaveText('6 st');
	await page.getByRole('button', { name: 'Mindre: Blåbär' }).click();
	await expect(amount).toHaveText('5 st');
	await saved(page);
	await expect(amount).toHaveText('5 st');

	// Removed and put back; removed again it is gone once the review is left.
	const remove = page.getByRole('button', { name: 'Ta bort Havregryn' });
	await remove.click();
	await page.getByRole('button', { name: 'Ångra: Havregryn' }).click();
	await expect(remove).toBeVisible();
	await remove.click();
	expect(loads()).toBe(0);
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL(/\/handla$/);
	await expect(page.getByRole('checkbox', { name: 'Blåbär' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Ändra mängd: Blåbär' })).toHaveText('5 st');
	await expect(page.getByRole('checkbox', { name: 'Havregryn' })).toHaveCount(0);
	await reload(page);
	await expect(page.getByRole('button', { name: 'Ändra mängd: Blåbär' })).toHaveText('5 st');
	await expect(page.getByRole('checkbox', { name: 'Havregryn' })).toHaveCount(0);
});

test('the phone’s own back deletes what is struck, and closing the app does not', async ({
	page
}) => {
	await review(page);
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	await field.fill('Honung');
	await page.keyboard.press('Enter');
	const remove = page.getByRole('button', { name: 'Ta bort Honung' });
	await remove.click();
	// Loaded again, as when the app is closed and opened, it is still there.
	await reload(page);
	await remove.click();
	await page.goBack();
	await expect(page).toHaveURL(/\/handla$/);
	await expect(page.getByRole('checkbox', { name: 'Blåbär' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Honung' })).toHaveCount(0);
});

test('the list is sent as text, without what is in the basket or removed', async ({ page }) => {
	await open(page, '/handla');
	await fromFabMenu(page, 'Lägg till en vara');
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	for (const text of ['Russin', 'Tandkräm']) {
		await field.fill(text);
		await page.keyboard.press('Enter');
	}
	await page.getByRole('button', { name: 'Stäng' }).click();
	await saved(page);

	// Ticked off just before, with a slow answer, it is still not sent.
	await page.route(/handla\?\/check$/, async (route) => {
		await new Promise((done) => setTimeout(done, 500));
		await route.continue();
	});
	await review(page);
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await page.getByRole('checkbox', { name: 'Russin' }).click();
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await expect(inReview(page, 'Tandkräm')).toBeVisible();
	await expect(inReview(page, 'Russin')).toHaveCount(0);

	await page.getByRole('button', { name: 'Ta bort Tandkräm' }).click();
	await send(page);
	await expect.poll(() => sentTexts(page)).toHaveLength(1);
	const rows = (await sentTexts(page))[0].split('\n');
	expect(rows).toContain('Blåbär 5 st');
	expect(rows.join()).not.toMatch(/Russin|Tandkräm/);
	expect(rows).toHaveLength(await page.getByRole('listitem').count());
	await expect(inReview(page, 'Tandkräm')).toHaveCount(0);
	await saved(page);
	await reload(page);
	await expect(inReview(page, 'Tandkräm')).toHaveCount(0);
});

test('without a share sheet the list is copied, and a closed one is no error', async ({
	page,
	context
}) => {
	await review(page, 'is missing');
	await send(page);
	await expect(page.getByText('Listan är kopierad')).toBeVisible();
	expect((await sentTexts(page))[0]).toContain('Blåbär 5 st');

	const other = await context.newPage();
	await review(other, 'is closed');
	await other.getByRole('button', { name: 'Ta bort Blåbär' }).click();
	await send(other);
	await expect(other.getByRole('button', { name: 'Klar, skicka listan' })).toBeEnabled();
	await expect(other.getByText('Listan är kopierad')).toHaveCount(0);
	await expect(other.getByRole('alert')).toHaveCount(0);
	// Not sent, so what is struck can still be put back.
	await other.getByRole('button', { name: 'Ångra: Blåbär' }).click();
	await saved(other);
	await expect(other.getByRole('button', { name: 'Ta bort Blåbär' })).toBeVisible();
});

test('two phones change different items without undoing each other', async ({ page, context }) => {
	await review(page);
	const other = await context.newPage();
	await review(other);
	await other.getByRole('button', { name: 'Mer: Blåbär' }).click();
	await saved(other);
	await page.getByRole('textbox', { name: 'Lägg till en vara' }).fill('Senap');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Ändra mängd: Blåbär' })).toHaveText('6 st');
});

test('a phone with the list from before it was made again ticks off no other item', async ({
	page,
	context
}) => {
	const lentils = 'Till linsgryta i handlaprovet';
	const makeAgain = async () => {
		await open(page, '/handla');
		await page.getByRole('button', { name: 'Gör om listan från veckan' }).click();
		const status = page.getByRole('status').filter({ hasText: 'Claude gör listan' });
		await expect(status).toBeVisible();
		await expect(status).toBeHidden();
	};
	const moveLentils = async (from: string, to: string) => {
		// Chrome sends no touches to a page behind another.
		await page.bringToFront();
		await open(page, '/');
		await holdAndDrag(
			page,
			page.getByRole('button', { name: `Middag ${from}: Linsgryta i handlaprovet` }),
			page.getByRole('button', { name: new RegExp(`^Middag ${to}:`) })
		);
		await expect(
			page.getByRole('button', { name: `Middag ${to}: Linsgryta i handlaprovet` })
		).toBeVisible();
	};
	// Made again first, so that the week's items were the last ones added. Then the dishes are eaten
	// in another order, which puts another item in the lentils' place.
	await makeAgain();
	const other = await context.newPage();
	await open(other, '/handla');
	await moveLentils('måndag', 'onsdag');
	await makeAgain();
	await reload(page);
	const list = await page.getByRole('main').ariaSnapshot();

	// The item is gone, so nothing is ticked off, and the answer shows the new list.
	const answer = other.waitForResponse(/handla\?\/check$/);
	await other.getByRole('checkbox', { name: lentils }).click();
	await answer;
	await saved(other);
	await expect(other.getByRole('checkbox', { name: lentils })).toBeVisible();
	await expect(other.getByRole('checkbox', { name: lentils })).not.toBeChecked();
	await reload(page);
	expect(await page.getByRole('main').ariaSnapshot()).toBe(list);

	// Back, as the tests after this one find the week.
	await moveLentils('onsdag', 'måndag');
});

test('a slow answer does not undo a later change to another item', async ({ page }) => {
	await review(page);
	const blueberries = page.getByRole('button', { name: 'Ändra mängd: Blåbär' });
	const before = parseInt(await blueberries.innerText());
	let slow = true;
	await page.route(/handla\?\/edit$/, async (route) => {
		if (slow) {
			slow = false;
			await new Promise((done) => setTimeout(done, 700));
		}
		await route.continue();
	});
	await page.getByRole('button', { name: 'Mer: Blåbär' }).click();
	await page.getByRole('textbox', { name: 'Lägg till en vara' }).fill('Kanel');
	await page.keyboard.press('Enter');
	await saved(page);
	expect(slow).toBe(false);
	await expect(blueberries).toHaveText(`${before + 1} st`);
	await expect(inReview(page, 'Kanel')).toBeVisible();
});

test('changes that wait for a slow one are sent when the app is put away', async ({ page }) => {
	await open(page, '/handla');
	const sent: string[] = [];
	let answer = () => {};
	const slow = new Promise<void>((done) => (answer = done));
	await page.route(/handla\?\/check$/, async (route) => {
		sent.push(route.request().url());
		await slow;
		await route.continue();
	});
	const boxes = ['Blåbär', 'Kanel'].map((name) => page.getByRole('checkbox', { name }));
	for (const box of boxes) await box.click();
	await expect.poll(() => sent).toHaveLength(1);
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect.poll(() => sent).toHaveLength(2);
	answer();
	await saved(page);
	await page.getByRole('button', { name: /I korgen/ }).click();
	for (const box of boxes) {
		await expect(box).toBeChecked();
		await box.click();
		await expect(box).not.toBeChecked();
	}
	await saved(page);
});

test('what could not be saved is said before the view is left', async ({ page }) => {
	await review(page);
	const back = page.getByRole('link', { name: 'Tillbaka' });
	await page.route(/handla\?\//, (route) => route.abort());
	await page.getByRole('button', { name: 'Ta bort Kanel' }).click();
	await back.click();
	await expect(page.getByRole('alert')).toContainText('Det gick inte att spara');
	await expect(page.getByRole('button', { name: 'Ta bort Kanel' })).toBeVisible();
	// It is not held for good.
	await back.click();
	await expect(page).toHaveURL(/\/handla$/);

	// An item that could not be ticked off is not taken for bought.
	await page.route(/handla\?\/check$/, async (route) => {
		await new Promise((done) => setTimeout(done, 500));
		await route.abort();
	});
	await page.getByRole('checkbox', { name: 'Kanel' }).click();
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await expect(page.getByRole('alert')).toContainText('Det gick inte att spara');
	await expect(page.getByRole('checkbox', { name: 'Kanel' })).not.toBeChecked();
	await expect(page).toHaveURL(/\/handla$/);
});

test('the review is left as usual while Claude makes another week’s list', async ({ page }) => {
	await open(page, '/handla');
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route(/handla\?\/make$/, async (route) => {
		await held;
		await route.continue();
	});
	const otherWeek = page.locator('.week-nav a.kh-icon-btn');
	const status = page.getByRole('status').filter({ hasText: 'Claude gör listan' });
	await otherWeek.click();
	await expect(page).toHaveURL(/vecka=/);
	await page.getByRole('button', { name: /listan från veckan/ }).click();
	await expect(status).toBeVisible();
	await otherWeek.click();
	await expect(status).toBeHidden();
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gå igenom listan');
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Handla');
	release();
	await saved(page);
});

test('one who goes elsewhere while the list is saved is not pulled to the review', async ({
	page
}) => {
	await open(page, '/handla');
	await page.route(/handla\?\/check$/, async (route) => {
		await new Promise((done) => setTimeout(done, 800));
		await route.continue();
	});
	const kanel = page.getByRole('checkbox', { name: 'Kanel' });
	await kanel.click();
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await page.getByRole('link', { name: 'Rätter' }).click();
	await expect(page).toHaveURL(/\/ratter$/);
	await saved(page);
	await page.waitForTimeout(300);
	await expect(page).toHaveURL(/\/ratter$/);
	await open(page, '/handla');
	await page.getByRole('button', { name: /I korgen/ }).click();
	await kanel.click();
	await saved(page);
});

test('the list is sent with the columns chosen in Inställningar, in their order', async ({
	page
}) => {
	await open(page, '/installningar');
	await page.getByRole('button', { name: 'Flytta Mängd' }).press('ArrowUp');
	await saved(page);
	await review(page);
	await send(page);
	await expect.poll(() => sentTexts(page)).toHaveLength(1);
	const [ordered] = await sentTexts(page);
	expect(ordered.split('\n')).toEqual(expect.arrayContaining(['7 st Blåbär', 'Kaffe']));
	expect(ordered).not.toMatch(/\t| {2}|^ | $/m);

	await open(page, '/installningar');
	await page.getByRole('button', { name: 'Ta bort Mängd' }).click();
	await saved(page);
	await open(page, '/handla');
	await page.getByRole('button', { name: 'Skicka listan' }).click();
	await send(page);
	await expect.poll(() => sentTexts(page)).toHaveLength(1);
	const [names] = await sentTexts(page);
	expect(names.split('\n')).toContain('Blåbär');
	await open(page, '/installningar');
	await page.getByRole('button', { name: 'Lägg till Mängd' }).click();
	await saved(page);
});

test('a line added above what is in the basket is on the list once it is updated', async ({
	page
}) => {
	// The made-up Claude lists the first line of each dish.
	const first = page.getByRole('checkbox', { name: 'Till fiskgratäng' });
	await open(page, '/handla');
	await first.click();
	await expect(first).toBeHidden();

	await open(page, '/ratter/1/redigera');
	const ingredients = page.getByLabel('Ingredienser');
	const lines = await ingredients.inputValue();
	await ingredients.fill(`1 purjolök\n${lines}`);
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByText('1 purjolök')).toBeVisible();

	await open(page, '/handla');
	await page.getByRole('button', { name: 'Uppdatera listan' }).click();
	await expect(first).toBeVisible();
	await expect(first).not.toBeChecked();

	// Ticked off too, the same lines in another order bring nothing back.
	await first.click();
	await expect(first).toBeHidden();
	await open(page, '/ratter/1/redigera');
	await ingredients.fill(`${lines}\n1 purjolök`);
	await page.getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByText('1 purjolök')).toBeVisible();
	await open(page, '/handla');
	const update = page.getByRole('button', { name: 'Uppdatera listan' });
	await update.click();
	await expect(update).toHaveCount(0);
	await expect(first).toBeHidden();
});

test('nothing left to buy has no button to send it', async ({ page }) => {
	await open(page, '/handla');
	const unticked = page.locator('.kh-check:not(:checked)');
	const button = page.getByRole('button', { name: 'Skicka listan' });
	await expect(button).toBeVisible();
	for (let left = await unticked.count(); left > 0; left--) {
		await unticked.first().click();
		await expect(unticked).toHaveCount(left - 1);
	}
	await expect(button).toHaveCount(0);
	await saved(page);
});
