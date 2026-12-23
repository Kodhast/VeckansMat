import { expect, test, type Page } from '@playwright/test';
import { open, saved } from '../../../../test/e2e.ts';
import { addWeeks, mondayOf, swedishToday } from '../../../lib/weeks.ts';

// The numbers and prices of products at Coop in the list sent as text (#266), against a made-up
// shop. The tests share a list, so they run in order.
test.describe.configure({ mode: 'serial' });

// Named, as the week shown first is this one or the next, by the day of the week.
const WEEK = mondayOf(swedishToday());
const NEXT_WEEK = addWeeks(WEEK, 1);

const section = (page: Page, name: string) => page.getByRole('list', { name });
const sheet = (page: Page) => page.getByRole('dialog');

/** Opens the review with a share sheet that keeps what it is given. */
async function review(page: Page) {
	await page.addInitScript(() => {
		const sent: string[] = [];
		Object.assign(window, { sent });
		navigator.share = async (data) => void sent.push(data?.text ?? '');
	});
	await open(page, `/handla/genomgang?vecka=${WEEK}`);
}

async function sentRows(page: Page) {
	await page.getByRole('button', { name: 'Klar, skicka listan' }).click();
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { sent: string[] }).sent.length))
		.toBeGreaterThan(0);
	const text = await page.evaluate(() => (window as unknown as { sent: string[] }).sent.at(-1));
	return text!.split('\n');
}

async function add(page: Page, ...texts: string[]) {
	const field = page.getByRole('textbox', { name: 'Lägg till en vara' });
	for (const text of texts) {
		await field.fill(text);
		await page.keyboard.press('Enter');
	}
	await saved(page);
}

test('the columns and the postcode are chosen in Inställningar', async ({ page }) => {
	await review(page);
	await add(page, 'Gul lök', 'Bröd', 'Raketbränsle');
	// Nothing about Coop for one who has not asked for it.
	await expect(page.getByRole('region', { name: 'Varor hos Coop' })).toHaveCount(0);
	expect(await sentRows(page)).toContain('Gul lök');

	await open(page, '/installningar');
	const delivery = page.getByRole('region', { name: 'Coops hemleverans' });
	await expect(delivery).toHaveCount(0);
	await page.getByRole('button', { name: 'Lägg till Artikelnummer' }).click();
	await page.getByRole('button', { name: 'Flytta Artikelnummer' }).press('ArrowUp');
	await page.getByRole('button', { name: 'Flytta Artikelnummer' }).press('ArrowUp');
	await page.getByRole('button', { name: 'Lägg till Pris' }).click();
	await expect(page.getByRole('region', { name: 'Så blir en rad' })).toContainText(
		'2000000000042\tMjölk\t3 st\t12,95 kr'
	);
	await saved(page);

	// Without a store, the view says what is missing instead of trying.
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await expect(page.getByText('Skriv in ert postnummer först')).toBeVisible();

	await open(page, '/installningar');
	await delivery.getByRole('button', { name: 'Skriv in' }).click();
	const field = sheet(page).getByRole('textbox', { name: 'Postnummer' });
	await field.fill('1234');
	await page.keyboard.press('Enter');
	await expect(sheet(page).getByRole('alert')).toHaveText('Skriv postnumret med fem siffror.');
	await field.fill('999 99');
	await page.keyboard.press('Enter');
	await expect(sheet(page).getByRole('alert')).toHaveText(
		'Coop levererar inte hem till det postnumret.'
	);
	await field.fill('123 45');
	await page.keyboard.press('Enter');
	await expect(delivery).toContainText('Postnummer 123 45, från Stora Coop Exempelby');
	await expect(sheet(page)).toHaveCount(0);
});

test('Claude suggests a product for each item, and one is changed', async ({ page }) => {
	await review(page);
	const box = page.getByRole('region', { name: 'Varor hos Coop' });
	await expect(box).toContainText('3 varor saknar artikelnummer');
	await box.getByRole('link', { name: 'Välj varor hos Coop' }).click();

	const onion = section(page, 'Nya säkra val').getByRole('listitem');
	await expect(onion).toContainText('Gul lök lösvikt · 14,95 kr/kg');
	await expect(onion.getByRole('link', { name: 'Visa Gul lök lösvikt hos Coop' })).toHaveAttribute(
		'href',
		'https://www.coop.se/handla/varor/x-2000000000011'
	);
	await expect(section(page, 'Titta extra på')).toContainText('Ni skrev bara bröd');
	await expect(section(page, 'Hittades inte')).toContainText('Raketbränsle');
	await expect(section(page, 'Hittades inte').getByRole('link')).toHaveCount(0);

	await page.getByRole('button', { name: 'Byt vara: Bröd' }).click();
	await expect(sheet(page)).toContainText('Ni skrev bara bröd. Vilket menar ni?');
	await expect(sheet(page).getByRole('radio', { name: /Rågbröd skivat/ })).toBeChecked();
	await sheet(page)
		.getByRole('radio', { name: /Formfranska/ })
		.check();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await expect(section(page, 'Nya säkra val')).toContainText('Formfranska 700 g · 22,50 kr');
	await expect(section(page, 'Titta extra på')).toHaveCount(0);

	// One Coop has under another name is searched for.
	await page.getByRole('button', { name: 'Byt vara: Raketbränsle' }).click();
	await expect(sheet(page)).toContainText('Inga förslag');
	await sheet(page).getByRole('searchbox').fill('röd');
	await sheet(page)
		.getByRole('radio', { name: /Röd lök/ })
		.check();
	await page.route('**/handla/coop?/pick', async (route) => {
		await new Promise((done) => setTimeout(done, 800));
		await route.continue();
	});
	await sheet(page).getByRole('button', { name: 'Välj' }).click();

	// Back in the review, the list is sent with what was chosen, though it was slow to be saved.
	await page.getByRole('button', { name: 'Klar' }).click();
	await expect(page.getByText('Sparar …')).toBeVisible();
	await expect(box).toContainText('Alla varor har artikelnummer');
	expect(await sentRows(page)).toEqual(
		expect.arrayContaining([
			'2000000000011\tGul lök\t\t14,95 kr/kg',
			'2000000000059\tBröd\t\t22,50 kr',
			'2000000000028\tRaketbränsle\t\t4,50 kr'
		])
	);

	// Klar once more leaves without waiting, and only one step back.
	await box.getByRole('link').click();
	await page.getByRole('button', { name: 'Byt vara: Raketbränsle' }).click();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await page.getByRole('button', { name: 'Klar' }).click();
	await expect(page.getByText('Sparar …')).toBeVisible();
	await page.getByRole('button', { name: 'Klar' }).click();
	await expect(box).toBeVisible();
	await saved(page);
	await expect(box).toBeVisible();
});

test('the choice is remembered to another week, and none is a choice too', async ({ page }) => {
	await open(page, `/handla/genomgang?vecka=${NEXT_WEEK}`);
	await add(page, 'bröd', 'Gul lök');
	await page.getByRole('link', { name: 'Se varorna hos Coop' }).click();
	const same = section(page, 'Samma som förut');
	await expect(same).toContainText('Formfranska');
	await expect(same.getByRole('listitem')).toHaveCount(2);

	await page.getByRole('button', { name: 'Byt vara: Gul lök' }).click();
	await sheet(page)
		.getByRole('radio', { name: /Ingen vara/ })
		.check();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await expect(section(page, 'Hittades inte')).toContainText('Skickas utan nummer och pris');
	await saved(page);
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gå igenom listan');
	await expect(page.getByRole('region', { name: 'Varor hos Coop' })).toContainText(
		'1 vara utan artikelnummer'
	);
});

test('the list can be sent although Coop does not answer', async ({ page }) => {
	await review(page);
	await add(page, 'Rödlök');
	await page.route('**/handla/coop/valj', (route) =>
		route.fulfill({ status: 502, json: { error: 'Coop svarade inte. Försök igen om en stund.' } })
	);
	await page.getByRole('link', { name: 'Välj varor hos Coop' }).click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText('Coop svarade inte. Försök igen om en stund.');
	await expect(alert).toContainText('Listan går att skicka ändå.');
	await expect(section(page, 'Inte valda än')).toContainText('Rödlök');

	// A fault without words of its own.
	await page.unroute('**/handla/coop/valj');
	await page.route('**/handla/coop/valj', (route) =>
		route.fulfill({ status: 500, json: { status: 500, message: 'Internal Error' } })
	);
	await page.getByRole('button', { name: 'Försök igen' }).click();
	await expect(alert).toContainText('Något gick fel');
	await expect(section(page, 'Inte valda än')).toContainText('Rödlök');

	await page.unroute('**/handla/coop/valj');
	await page.getByRole('button', { name: 'Klar' }).click();
	expect(await sentRows(page)).toContain('\tRödlök');

	await page.getByRole('link', { name: 'Välj varor hos Coop' }).click();
	await expect(section(page, 'Inte valda än')).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a product that could not be saved goes back to what it was', async ({ page }) => {
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await expect(page.getByRole('button', { name: 'Byt vara: Bröd' })).toContainText('Formfranska');
	await page.route('**/handla/coop?/pick', (route) => route.abort());
	await page.getByRole('button', { name: 'Byt vara: Bröd' }).click();
	await sheet(page)
		.getByRole('radio', { name: /Rågbröd/ })
		.check();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await expect(page.getByRole('alert')).toContainText('Det gick inte att spara');
	await expect(page.getByRole('button', { name: 'Byt vara: Bröd' })).toContainText('Formfranska');
});
