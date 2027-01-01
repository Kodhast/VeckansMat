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
		'2000000000042 Mjölk 3 st 12,95 kr'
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
	await expect(section(page, 'Nya säkra val')).toContainText('2 för 42 kr');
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

	// What the product is offered for is told where the amount is changed, but not in the text.
	const bread = page.getByRole('listitem').filter({ hasText: 'Bröd' });
	await expect(bread).toContainText('2 för 42 kr');
	await expect(bread).toContainText('Formfranska 700 g');
	await expect(page.getByText(/ för \d+ kr/)).toHaveCount(1);
	await page.getByRole('button', { name: 'Ta bort Bröd' }).click();
	await expect(bread).not.toContainText('2 för 42 kr');
	await page.getByRole('button', { name: 'Ångra: Bröd' }).click();
	expect(await sentRows(page)).toEqual(
		expect.arrayContaining([
			'2000000000011 Gul lök 14,95 kr/kg',
			'2000000000059 Bröd 22,50 kr',
			'2000000000028 Raketbränsle 4,50 kr'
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

test('what the app has not read is looked for at Coop', async ({ page }) => {
	await review(page);
	await add(page, 'Fisk till fredag');
	await page.getByRole('link', { name: /varor.* hos Coop/ }).click();
	const row = page.getByRole('button', { name: 'Byt vara: Fisk till fredag' });
	const box = sheet(page).getByRole('searchbox');
	const look = sheet(page).getByRole('button', { name: 'Leta hos Coop' });
	await expect(section(page, 'Hittades inte')).toContainText('Fisk till fredag');

	// Every look takes a while, and is counted.
	let looks = 0;
	await page.route('**/handla/coop/varor', async (route) => {
		looks++;
		await new Promise((done) => setTimeout(done, 700));
		await route.continue();
	});

	// Closed while it looks, the sheet is as new the next time.
	await row.click();
	await expect(look).toHaveCount(0);
	await box.fill('raketbränsle');
	await expect(sheet(page)).toContainText('Inget bland varorna appen har hämtat.');
	expect(looks).toBe(0);
	await look.click();
	await expect(sheet(page)).toContainText('Letar hos Coop …');
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toHaveCount(0);
	await row.click();
	await expect(box).toHaveValue('');
	await expect(sheet(page)).not.toContainText('Letar hos Coop');

	// Another search meanwhile: only the latest answer is shown.
	await box.fill('raketbränsle');
	const late = page.waitForResponse(
		(response) => response.request().method() === 'POST' && /coop.varor$/.test(response.url())
	);
	await look.click();
	await box.fill('röd');
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeVisible();
	await (await late).finished();
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeVisible();
	await expect(look).toBeVisible();
	expect(looks).toBe(2);

	// Enter in an emptied field looks for nothing, but still searches.
	await box.fill('');
	await box.press('Enter');
	await expect(sheet(page)).toContainText('Inga förslag');

	// Enter looks too, and twice is once. The hits for the words before are gone meanwhile.
	await box.fill('röd');
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeVisible();
	await box.fill('raketbränsle');
	await box.press('Enter');
	await expect(sheet(page)).toContainText('Letar hos Coop …');
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toHaveCount(0);
	await box.press('Enter');
	await expect(sheet(page)).toContainText('Coop har inget som heter så.');
	await box.press('Enter');
	await expect(look).toHaveCount(0);
	expect(looks).toBe(3);

	await box.fill('filé');
	await expect(sheet(page)).toContainText('Inget bland varorna appen har hämtat.');
	await look.click();
	await sheet(page).getByRole('radio', { name: 'Torskfilé Exempel · 400 g · 89 kr' }).check();
	await expect(sheet(page)).toContainText('Medlemspris 2 för 150 kr');
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await saved(page);
	await page.getByRole('button', { name: 'Klar' }).click();
	const fish = page.getByRole('listitem').filter({ hasText: 'Fisk till fredag' });
	await expect(fish).toContainText('Medlemspris 2 för 150 kr');
	expect(await sentRows(page)).toContain('2000000000066 Fisk till fredag 89 kr');

	// More of it is bought for the offer, which stays in sight.
	const amount = page.getByRole('button', { name: 'Ändra mängd: Fisk till fredag' });
	await amount.click();
	await sheet(page).getByRole('textbox', { name: 'Mängd' }).fill('1 st');
	await sheet(page).getByRole('button', { name: 'Spara' }).click();
	await page.getByRole('button', { name: 'Mer: Fisk till fredag' }).click();
	await expect(amount).toHaveText('2 st');
	await expect(fish).toContainText('Medlemspris 2 för 150 kr');
	await saved(page);

	// With another text it is another item, which no product is chosen for.
	await amount.click();
	await sheet(page).getByRole('textbox', { name: 'Vara' }).fill('Fisk till lördag');
	await sheet(page).getByRole('button', { name: 'Spara' }).click();
	await expect(page.getByText('Fisk till lördag')).toBeVisible();
	await expect(page.getByText('Medlemspris 2 för 150 kr')).toHaveCount(0);
	await saved(page);
});

test('every hit can be scrolled to when there are more than fit', async ({ page }) => {
	await open(page, `/handla/coop?vecka=${WEEK}`);
	const products = Array.from({ length: 20 }, (_, i) => ({
		ean: `20000000001${10 + i}`,
		name: `Knäckebröd ${i + 1}`,
		brand: '',
		size: '500 g',
		price: '20 kr',
		image: null,
		offers: []
	}));
	await page.route('**/handla/coop/varor?*', (route) => route.fulfill({ json: products }));
	await page.getByRole('button', { name: 'Byt vara: Bröd' }).click();
	await sheet(page).getByRole('searchbox').fill('knäcke');
	const last = sheet(page).getByRole('radio', { name: /Knäckebröd 20/ });
	const look = sheet(page).getByRole('button', { name: 'Leta hos Coop' });
	await expect(look).toBeVisible();
	await expect(last).not.toBeInViewport();

	// By the wheel, as Playwright scrolls also what a finger cannot.
	await sheet(page).getByText('Knäckebröd 1', { exact: true }).hover();
	await page.mouse.wheel(0, 5000);
	await expect(last).toBeInViewport();
	await expect(look).toBeInViewport();
	await expect(sheet(page).getByRole('button', { name: 'Välj' })).toBeInViewport();
	await last.check();
	await expect(last).toBeChecked();

	// What is said about the look is above the list, so the sheet goes back there.
	await page.route('**/handla/coop/varor', (route) =>
		route.fulfill({ status: 502, json: { error: 'Coop svarade inte.' } })
	);
	await look.click();
	await expect(sheet(page).getByRole('alert')).toBeInViewport();
});

test('what stopped the look at Coop is said in the sheet', async ({ page }) => {
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await page.getByRole('button', { name: 'Byt vara: Bröd' }).click();
	await page.route('**/handla/coop/varor', (route) =>
		route.fulfill({ status: 502, json: { error: 'Coop svarade inte. Försök igen om en stund.' } })
	);
	await sheet(page).getByRole('searchbox').fill('knäcke');
	await sheet(page).getByRole('button', { name: 'Leta hos Coop' }).click();
	await expect(sheet(page).getByRole('alert')).toHaveText(
		'Coop svarade inte. Försök igen om en stund.'
	);
	await expect(sheet(page).getByRole('button', { name: 'Leta hos Coop' })).toBeVisible();

	// Also beside what was found before, when only some departments could be read.
	await page.unroute('**/handla/coop/varor');
	await page.route('**/handla/coop/varor', async (route) => {
		const response = await route.fetch();
		const { products } = await response.json();
		await route.fulfill({ json: { products, error: 'Coop svarade inte.' } });
	});
	await sheet(page).getByRole('searchbox').fill('röd');
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeVisible();
	await expect(sheet(page).getByRole('alert')).toHaveCount(0);
	await sheet(page).getByRole('button', { name: 'Leta hos Coop' }).click();
	await expect(sheet(page).getByRole('alert')).toHaveText('Coop svarade inte.');
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeVisible();
	await expect(sheet(page).getByRole('button', { name: 'Leta hos Coop' })).toBeVisible();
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
	expect(await sentRows(page)).toContain('Rödlök');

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

test('of two quick choices the last one counts', async ({ page }) => {
	await open(page, `/handla/coop?vecka=${WEEK}`);
	const row = page.getByRole('button', { name: 'Byt vara: Bröd' });
	const choose = async (name: RegExp) => {
		await row.click();
		await sheet(page).getByRole('radio', { name }).check();
		await sheet(page).getByRole('button', { name: 'Välj' }).click();
		await expect(sheet(page)).toBeHidden();
	};
	// The first is slow, and would be saved over the second if they were sent at the same time.
	let count = 0;
	await page.route('**/handla/coop?/pick', async (route) => {
		if (++count === 1) await new Promise((done) => setTimeout(done, 1500));
		await route.continue();
	});
	await choose(/Rågbröd/);
	await choose(/Ingen vara/);
	await saved(page);
	expect(count).toBe(2);
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await expect(row).toContainText('Skickas utan nummer och pris');

	// One that fails goes back to the one saved before it, not to what the page was loaded with.
	await choose(/Rågbröd/);
	await saved(page);
	await page.route('**/handla/coop?/pick', (route) => route.abort());
	await choose(/Ingen vara/);
	await expect(page.getByRole('alert')).toContainText('Det gick inte att spara');
	await expect(row).toContainText('Rågbröd');

	// One that fails does not take away a later one that was saved.
	await page.unrouteAll();
	count = 0;
	await page.route('**/handla/coop?/pick', async (route) => {
		if (++count > 1) return route.continue();
		await new Promise((done) => setTimeout(done, 1500));
		await route.abort();
	});
	await choose(/Ingen vara/);
	await choose(/Formfranska/);
	await saved(page);
	await expect(row).toContainText('Formfranska');
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('what the server learns after a choice was saved is shown', async ({ page }) => {
	const bread = (name: string, reason: string) => ({
		item: 'bröd',
		product: { ean: '1', name, brand: '', size: '', price: '20 kr', offers: [], image: null },
		reason,
		byHand: true,
		isNew: true,
		isOld: false,
		isUnseen: !!reason
	});
	// The first answer was on its way when the choice was made, the second came after it.
	let release = () => {};
	const chosen = new Promise<void>((done) => (release = done));
	let releaseLast = () => {};
	const looked = new Promise<void>((done) => (releaseLast = done));
	let count = 0;
	await page.route('**/handla/coop/valj', async (route) => {
		const isFirst = ++count === 1;
		await (isFirst ? chosen : looked);
		await route.fulfill({
			json: isFirst
				? { step: 'read', left: 1, choices: [bread('Gammalt svar', '')] }
				: { step: 'done', left: 0, choices: [bread('Rågbröd', 'Syns inte längre')] }
		});
	});
	await open(page, `/handla/coop?vecka=${WEEK}`);
	const row = page.getByRole('button', { name: 'Byt vara: Bröd' });
	await row.click();
	await sheet(page)
		.getByRole('radio', { name: /Rågbröd/ })
		.check();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await saved(page);
	release();
	await expect.poll(() => count).toBe(2);
	await expect(row).toContainText('Rågbröd');
	await expect(row).not.toContainText('Syns inte längre');
	releaseLast();
	await expect(row).toContainText('Syns inte längre');
});

test('a product the store no longer shows can be kept', async ({ page }) => {
	await open(page, '/installningar');
	const delivery = page.getByRole('region', { name: 'Coops hemleverans' });
	await delivery.getByRole('button').first().click();
	await sheet(page).getByRole('textbox', { name: 'Postnummer' }).fill('543 21');
	await page.keyboard.press('Enter');
	await expect(delivery).toContainText('Stora Coop Brödköping');

	// Red onion was chosen for it in the store before; this one has only bread.
	await open(page, `/handla/coop?vecka=${WEEK}`);
	const row = page.getByRole('button', { name: 'Byt vara: Raketbränsle' });
	const check = section(page, 'Titta extra på');
	await expect(check).toContainText('Syns inte längre på Coops sida');
	await expect(check).toContainText('Raketbränsle');
	await row.click();
	await expect(sheet(page).getByRole('radio', { name: /Röd lök/ })).toBeChecked();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await saved(page);
	await expect(page.getByText(/finns inte längre/)).toHaveCount(0);
	await expect(row).toContainText('4,50 kr, gammalt pris');
	await expect(row).not.toContainText('Syns inte längre');

	// The same once loaded again.
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await expect(row).toContainText('4,50 kr, gammalt pris');
	await expect(row).not.toContainText('Syns inte längre');

	// The review tells of the old price, and does not ask for new ones.
	await review(page);
	const box = page.getByRole('region', { name: 'Varor hos Coop' });
	await expect(box).toContainText('inte längre syns hos Coop');
	await expect(box).not.toContainText('Hämta nya priser');

	// It can still be changed to no product.
	await open(page, `/handla/coop?vecka=${WEEK}`);
	await row.click();
	await sheet(page)
		.getByRole('radio', { name: /Ingen vara/ })
		.check();
	await sheet(page).getByRole('button', { name: 'Välj' }).click();
	await saved(page);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(row).toContainText('Skickas utan nummer och pris');
});
