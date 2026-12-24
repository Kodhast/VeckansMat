import { expect, test, type Locator } from '@playwright/test';
import { assertSinglePrimaryAction } from '@kodhast/web-ui/prov.js';
import {
	countLoads,
	fromFabMenu,
	holdAndDrag,
	open,
	reload,
	saved,
	writeDay
} from '../../test/e2e';
import { mondayOf, shownWeek, swedishToday } from '../lib/weeks';

// D-3: högst en primär handling (fylld knapp eller huvudknappen) synlig när varje prov är klart.
test.afterEach(async ({ page }) => assertSinglePrimaryAction(page));

// The made-up dishes come from test/e2e-seed.sql. Veckan shows this week or the next, so the
// tests do not depend on which day they run.
test.describe.configure({ mode: 'serial' });

test('a week is written as quickly as on a note', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: /^Middag måndag/ }).click();
	await page.getByRole('textbox', { name: 'Middag måndag' }).fill('fiskgr');
	await page.getByRole('button', { name: /^Fiskgratäng/ }).click();
	await expect(page.getByRole('button', { name: 'Middag måndag: Fiskgratäng' })).toBeVisible();

	// Writing a day does not load the page again, so nothing on it jumps.
	const loads = countLoads(page);

	// Enter writes the day and goes on to the next.
	await page.getByRole('button', { name: /^Middag tisdag/ }).click();
	await page.getByRole('textbox', { name: 'Middag tisdag' }).fill('Ärtgryta med bacon');
	await expect(page.getByRole('button', { name: 'Ny rätt: ”Ärtgryta med bacon”' })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('textbox', { name: 'Middag onsdag' })).toBeFocused();
	await page.getByRole('button', { name: 'Rester', exact: true }).click();

	// Lunch on a weekday.
	await page.getByRole('button', { name: 'Lunch en vardag' }).click();
	await page.getByRole('group', { name: 'Välj dag för lunch' }).getByText('Tor').click();
	await page.getByRole('textbox', { name: 'Lunch torsdag' }).fill('Ostfrallor');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Lunch torsdag: Ostfrallor' })).toBeVisible();
	// The lunch stands under its day's dinner on the menu.
	await expect(
		page
			.getByRole('listitem')
			.filter({ has: page.getByRole('button', { name: /^Middag torsdag/ }) })
			.getByRole('button', { name: 'Lunch torsdag: Ostfrallor' })
	).toBeVisible();

	await saved(page);
	expect(loads()).toBe(0);
	await reload(page);
	await expect(page.getByRole('button', { name: 'Middag måndag: Fiskgratäng' })).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Middag tisdag: Ärtgryta med bacon' })
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Middag onsdag: Rester' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Lunch torsdag: Ostfrallor' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Lunch lördag: tom' })).toBeVisible();

	// The new dish is a recipe with just a name, and the week is among the old weeks.
	await open(page, '/ratter');
	await expect(page.locator('a.kh-row', { hasText: 'Ärtgryta med bacon' })).toBeVisible();

	// Emptying a day takes it off the week.
	await open(page, '/');
	await page.getByRole('button', { name: 'Middag onsdag: Rester' }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await expect(page.getByRole('button', { name: 'Middag onsdag: tom' })).toBeVisible();

	// Föreslå veckan in the FAB menu on another tab goes to Veckan and asks as its own button does,
	// since the week has days in it; nothing changes when it is cancelled.
	await open(page, '/ratter');
	await fromFabMenu(page, 'Föreslå veckan');
	await expect(page).toHaveURL('/');
	const dialog = page.locator('dialog.kh-dialog');
	await expect(dialog).toHaveAttribute('open');
	await expect(dialog).toContainText('Föreslå veckan?');
	await dialog.getByRole('button', { name: 'Avbryt' }).click();
	await expect(dialog).not.toHaveAttribute('open');
	await expect(page.getByRole('button', { name: 'Middag måndag: Fiskgratäng' })).toBeVisible();
	// On Veckan itself it asks in place.
	await fromFabMenu(page, 'Föreslå veckan');
	await expect(dialog).toHaveAttribute('open');
	await dialog.getByRole('button', { name: 'Avbryt' }).click();
	await expect(dialog).not.toHaveAttribute('open');
});

test('a day is written with the keyboard alone', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: /^Middag fredag/ }).click();
	await page.getByRole('textbox', { name: 'Middag fredag' }).fill('linss');
	// Tab goes past the clear button to the suggestion, without writing what is typed.
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: /^Linssoppa/ })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Middag fredag: Linssoppa' })).toBeVisible();

	await page.getByRole('button', { name: 'Middag fredag: Linssoppa' }).click();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Töm raden' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Middag fredag: tom' })).toBeVisible();

	await open(page, '/ratter');
	await expect(page.getByText('linss', { exact: true })).toHaveCount(0);
});

test('a day is chosen without writing, from the usual dishes or all of them', async ({ page }) => {
	// Reached from another view, as the app's components are then already there (#116).
	await open(page, '/ratter');
	await page.getByRole('link', { name: 'Veckan' }).click();
	const loads = countLoads(page);
	const sunday = page.getByRole('textbox', { name: 'Middag söndag' });

	// The usual dishes show before anything is written. The favourite Ostfrallor is not among
	// them, since the first test wrote it on the week.
	await page.getByRole('button', { name: /^Middag söndag/ }).click();
	const usual = page.locator('.suggestions button');
	await expect(usual).toHaveText([/^Linssoppa/, 'Alla rätter']);
	await usual.first().click();
	await expect(page.getByRole('button', { name: 'Middag söndag: Linssoppa' })).toBeVisible();

	// A day with a dish opens with it selected, so writing replaces it, and a dish already on the
	// week is not offered again.
	await page.getByRole('button', { name: 'Middag söndag: Linssoppa' }).click();
	await expect(sunday).toHaveValue('Linssoppa');
	expect(await sunday.evaluate((input: HTMLInputElement) => input.selectionEnd)).toBe(9);
	expect(await sunday.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(0);
	await expect(page.getByRole('button', { name: /^Linssoppa/ })).toHaveCount(0);
	await page.keyboard.type('Fisk');
	await expect(sunday).toHaveValue('Fisk');
	await page.keyboard.press('Escape');

	// All the dishes, by sort and by what is written, and a new one.
	await page.getByRole('button', { name: 'Middag söndag: Linssoppa' }).click();
	await page.getByRole('button', { name: 'Alla rätter' }).click();
	const sheet = page.getByRole('dialog', { name: 'Middag söndag' });
	await expect(sheet.getByRole('button', { name: /^Linssoppa/ })).toBeVisible();
	await sheet.getByRole('button', { name: 'Fisk', exact: true }).click();
	await expect(sheet.getByRole('button', { name: /^Fiskgratäng/ })).toBeVisible();
	await expect(sheet.getByRole('button', { name: /^Linssoppa/ })).toHaveCount(0);
	await sheet.getByRole('button', { name: 'Fisk', exact: true }).click();
	const search = sheet.getByRole('searchbox', { name: 'Sök eller skriv en ny rätt' });
	await expect(search).toBeInViewport();
	await search.fill('soppa');
	await expect(sheet.getByRole('button', { name: /^Linssoppa/ })).toBeVisible();
	await expect(sheet.getByRole('button', { name: /^Fiskgratäng/ })).toHaveCount(0);
	await search.fill('Ugnsomelett');
	await sheet.getByRole('button', { name: 'Ny rätt: ”Ugnsomelett”' }).click();
	// Focus goes back to the day.
	await expect(page.getByRole('button', { name: 'Middag söndag: Ugnsomelett' })).toBeFocused();

	await saved(page);
	expect(loads()).toBe(0);
	await reload(page);
	await expect(page.getByRole('button', { name: 'Middag söndag: Ugnsomelett' })).toBeVisible();
	await open(page, '/ratter');
	await expect(page.locator('a.kh-row', { hasText: 'Ugnsomelett' })).toBeVisible();

	// The day is left as it was.
	await open(page, '/');
	await page.getByRole('button', { name: 'Middag söndag: Ugnsomelett' }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await expect(page.getByRole('button', { name: 'Middag söndag: tom' })).toBeVisible();
	await saved(page);
});

test('who eats is chosen per week, and nothing more is set there', async ({ page }) => {
	const people = ['Ätare Ett', 'Ätare Två'];
	for (const name of people) {
		await open(page, '/installningar/ny');
		await page.getByLabel('Namn').fill(name);
		await page.getByLabel('Krav').fill(`${name} äter inte svamp`);
		await page.getByRole('button', { name: 'Spara' }).click();
		await expect(page.locator('a.kh-row', { hasText: name })).toBeVisible();
	}

	await open(page, '/');
	// Who eats is a line on the menu, which opens a sheet with a chip for each person and nothing else.
	const line = page.getByRole('button', { name: /äter$/ });
	await line.click();
	// A tap in the sheet leaves it open; one beside it closes it.
	const sheet = page.getByRole('dialog', { name: 'Vilka äter?' });
	await sheet.getByRole('heading', { name: 'Vilka äter?' }).click();
	await expect(sheet).toBeVisible();
	await page.mouse.click(180, 40);
	await expect(sheet).toBeHidden();
	await line.click();
	const chips = people.map((name) => page.getByRole('button', { name, exact: true }));
	await expect(chips[0]).toHaveAttribute('aria-pressed', 'false');
	// Two quick taps both count, even before the first is saved.
	await chips[0].click();
	await chips[1].click();
	// What they do not eat is set in Inställningar, so the sheet neither shows it nor links there.
	await expect(page.getByText('Ätare Två äter inte svamp')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Ändra personer och regler' })).toHaveCount(0);
	await expect(line).toContainText('Ätare Ett och Ätare Två äter');
	await saved(page);
	await reload(page);
	await expect(line).toContainText('Ätare Ett och Ätare Två äter');
	await line.click();
	for (const chip of chips) await expect(chip).toHaveAttribute('aria-pressed', 'true');

	// The people are made up for this test, so they are removed again.
	for (const name of people) {
		await open(page, '/installningar');
		await page.locator('a.kh-row', { hasText: name }).click();
		await page.getByRole('button', { name: `Radera ${name}` }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Radera', exact: true }).click();
		// The person's own page has no rows either, so the list must be there first.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inställningar');
		await expect(page.locator('a.kh-row', { hasText: name })).toHaveCount(0);
	}
});

test('the arrows go between this week and the next', async ({ page }) => {
	await open(page, '/');
	const dates = page.locator('.dates');
	const first = await dates.textContent();
	// Only the arrow to the other week is a link.
	const arrow = page.locator('.week-nav a.kh-icon-btn');
	await expect(arrow).toHaveCount(1);
	await arrow.click();
	await expect(dates).not.toHaveText(first!);
});

test('a day opens for writing where it stands, without jumping', async ({ page }) => {
	await open(page, '/');
	const shown = page.getByRole('button', { name: /^Middag lördag/ });
	const before = await textTop(shown.locator('.dish'));
	await shown.click();
	const after = await textTop(page.getByRole('textbox', { name: 'Middag lördag' }));
	expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
	expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
	await page.keyboard.press('Escape');
});

test('the handwriting comes with the app, and nothing is fetched from elsewhere', async ({
	page,
	baseURL
}) => {
	const elsewhere: string[] = [];
	const fonts: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.origin !== new URL(baseURL!).origin) elsewhere.push(url.href);
		if (request.resourceType() === 'font') fonts.push(url.pathname);
	});
	await open(page, '/');
	const loaded = await page.evaluate(async () => {
		await document.fonts.ready;
		return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
	});
	expect(loaded).toEqual(expect.arrayContaining(['Caveat', 'Kalam']));
	for (const font of ['caveat', 'kalam']) expect(fonts.some((f) => f.includes(font))).toBe(true);
	expect(elsewhere).toEqual([]);
});

test('Claude suggests the week, and a day is swapped with one tap', async ({ page }) => {
	// The other week than the one the first test writes in. From Wednesday that is this week, so
	// the phone's clock is this Monday morning, when no day of either week has passed.
	await page.clock.setFixedTime(new Date(`${mondayOf(swedishToday())}T08:00:00+01:00`));
	await open(page, '/');
	await page.locator('.week-nav a.kh-icon-btn').click();
	await expect(page.getByRole('button', { name: 'Middag måndag: tom' })).toBeVisible();

	// When Claude fails, the week can be written by hand or asked for again.
	await page.getByLabel('Något särskilt den här veckan?').fill('Krascha');
	await page.getByRole('button', { name: 'Föreslå veckan', exact: true }).click();
	await expect(page.getByRole('alert')).toHaveText(/Claude kunde inte föreslå något just nu/);
	await expect(page.getByRole('button', { name: 'Middag måndag: tom' })).toBeVisible();

	// A wish stays while a day is written by hand, and the day stays when Claude suggests. The
	// question waits for the day to be saved, even when Föreslå veckan is tapped before that.
	await page.getByLabel('Något särskilt den här veckan?').fill('Något med pumpa');
	let saveRow!: () => void;
	const rowHeld = new Promise<void>((resolve) => (saveRow = resolve));
	await page.route(/\?\/row$/, async (route) => {
		await rowHeld;
		await route.continue();
	});
	await page.getByRole('button', { name: /^Middag tisdag/ }).click();
	await page.getByRole('textbox', { name: 'Middag tisdag' }).fill('Ärtsoppa');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Middag tisdag: Ärtsoppa' })).toBeVisible();
	await expect(page.getByLabel('Något särskilt den här veckan?')).toHaveValue('Något med pumpa');
	await page.getByRole('button', { name: 'Föreslå veckan', exact: true }).click();
	saveRow();
	const dialog = page.locator('dialog.kh-dialog');
	await expect(dialog).toHaveAttribute('open');
	await expect(dialog).toContainText('Föreslå veckan?');
	await expect(dialog).toContainText('Du har skrivit in tisdag själv.');
	await dialog.getByRole('button', { name: 'Fyll i resten' }).click();
	const monday = (dish: string) => page.getByRole('button', { name: `Middag måndag: ${dish}` });
	await expect(monday('Blomkålssoppa')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(monday('Blomkålssoppa')).toContainText('Senast v. 36');
	await expect(page.getByRole('button', { name: 'Middag söndag: Pannkakor' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Lunch lördag: Varm korv' })).toBeVisible();

	// A swap takes the next dish at once, and can be undone.
	await page.getByRole('button', { name: 'Byt Middag måndag' }).click();
	await expect(monday('Pytt i panna')).toBeVisible();
	const snackbar = page.locator('.kh-snackbar');
	await expect(snackbar).toContainText('Blomkålssoppa byttes mot Pytt i panna');
	await snackbar.getByRole('button', { name: 'Ångra' }).click();
	await expect(monday('Blomkålssoppa')).toBeVisible();

	// Past the alternatives, Claude is asked for new dishes for the day.
	for (const dish of ['Pytt i panna', 'Korv stroganoff', 'Fiskpinnar']) {
		await page.getByRole('button', { name: 'Byt Middag måndag' }).click();
		await expect(monday(dish)).toBeVisible();
	}

	// A new suggestion for the week asks first, and nothing changes when it is cancelled.
	const again = page.getByRole('button', { name: 'Nytt förslag på hela veckan' });
	await again.click();
	await expect(dialog).toContainText('Föreslå veckan igen?');
	await expect(dialog).toContainText('Du har skrivit in tisdag själv.');
	await dialog.getByRole('button', { name: 'Avbryt' }).click();
	await expect(dialog).not.toHaveAttribute('open');
	await expect(monday('Fiskpinnar')).toBeVisible();

	// Only Claude's dishes keeps what was written by hand.
	const loads = countLoads(page);
	await again.click();
	await dialog.getByRole('button', { name: 'Bara Claudes rätter' }).click();
	await expect(monday('Blomkålssoppa')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Middag tisdag: Ärtsoppa' })).toBeVisible();
	await saved(page);
	expect(loads()).toBe(0);
	await reload(page);
	await expect(page.getByRole('button', { name: 'Middag tisdag: Ärtsoppa' })).toBeVisible();
	await expect(monday('Blomkålssoppa')).toBeVisible();

	// The whole week replaces it too; with only Claude's dishes left, the question is shorter.
	await again.click();
	await dialog.getByRole('button', { name: 'Hela veckan' }).click();
	await expect(page.getByRole('button', { name: 'Middag tisdag: Kycklinggryta' })).toBeVisible();
	await again.click();
	await expect(dialog).toContainText(/Claudes rätter för vecka \d+ byts mot nya förslag\./);
	await page.keyboard.press('Escape');
	await expect(dialog).not.toHaveAttribute('open');
});

test('a new dish is voted on with a face from a small menu, and Aldrig mer is never suggested', async ({
	page
}) => {
	// Saturday in the week Veckan shows, on the phone, so the days before have passed.
	const { weekStart } = shownWeek(null, swedishToday());
	await page.clock.setFixedTime(new Date(`${weekStart}T12:00:00+01:00`).getTime() + 5 * DAY);
	await open(page, '/');
	// Enter goes on to the next day, which Escape closes.
	for (const [day, dish] of [
		['måndag', 'Linssoppa'],
		['torsdag', 'Bönchili'],
		['fredag', 'Shakshuka'],
		['söndag', 'Pho']
	]) {
		await writeDay(page, day, dish);
		await page.keyboard.press('Escape');
	}

	// Only a new dish from yesterday or today: not one eaten before, nor one still to come, nor
	// one from two days back, whose question is gone (#215).
	const vote = (dish: string) => page.locator(`button.kh-vote[aria-label*="${dish}"]`);
	const menu = (dish: string) => page.getByRole('menu', { name: `Röst på ${dish}` });
	await expect(vote('Linssoppa')).toHaveCount(0);
	await expect(vote('Pho')).toHaveCount(0);
	await expect(vote('Bönchili')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Byt Middag fredag' })).toHaveCount(0);

	// A tap opens the menu, and a tap outside closes it without a vote.
	await expect(vote('Shakshuka')).toHaveAttribute('aria-label', 'Hur var Shakshuka?');
	await expect(vote('Shakshuka')).toHaveAttribute('data-vote', '');
	await vote('Shakshuka').click();
	await expect(menu('Shakshuka')).toBeVisible();
	await page.getByRole('heading', { level: 1 }).click();
	await expect(menu('Shakshuka')).toBeHidden();
	await expect(vote('Shakshuka')).toHaveAttribute('aria-label', 'Hur var Shakshuka?');

	// Each face is a vote, saved without loading the page.
	const loads = countLoads(page);
	for (const [label, face] of [
		['Ny favorit', 'up'],
		['Ok', 'neutral'],
		['Aldrig mer', 'down']
	]) {
		await vote('Shakshuka').click();
		await menu('Shakshuka').getByRole('menuitemradio', { name: label }).click();
		await expect(menu('Shakshuka')).toBeHidden();
		await expect(vote('Shakshuka')).toHaveAttribute('data-vote', face);
		await expect(vote('Shakshuka')).toHaveAttribute(
			'aria-label',
			`Röst på Shakshuka: ${label}. Tryck för att ändra.`
		);
	}
	await saved(page);
	expect(loads()).toBe(0);
	await reload(page);
	await expect(vote('Shakshuka')).toHaveAttribute('data-vote', 'down');
	await vote('Shakshuka').click();
	await expect(
		menu('Shakshuka').getByRole('menuitemradio', { name: 'Aldrig mer' })
	).toHaveAttribute('aria-checked', 'true');
	await page.keyboard.press('Escape');

	// Rätter marks it, and the dish page shows the same vote and changes it.
	await open(page, '/ratter');
	const dish = page.locator('a.kh-row', { hasText: 'Shakshuka' });
	await expect(dish.getByRole('img', { name: 'Aldrig mer' })).toBeVisible();
	await dish.click();
	const word = page.locator('.vote-label');
	await expect(word).toHaveText('Aldrig mer');
	await vote('Shakshuka').click();
	await menu('Shakshuka').getByRole('menuitemradio', { name: 'Ny favorit' }).click();
	await expect(word).toHaveText('Ny favorit');
	await saved(page);
	await reload(page);
	await expect(word).toHaveText('Ny favorit');

	// A tap on the chosen face takes the vote away, which counts as ok.
	await vote('Shakshuka').click();
	await menu('Shakshuka').getByRole('menuitemradio', { name: 'Ny favorit' }).click();
	await expect(word).toHaveText('Hur var den?');
	await expect(vote('Shakshuka')).toHaveAttribute('data-vote', '');
	await saved(page);
	await reload(page);
	await expect(word).toHaveText('Hur var den?');
	await vote('Shakshuka').click();
	await menu('Shakshuka').getByRole('menuitemradio', { name: 'Aldrig mer' }).click();
	await expect(word).toHaveText('Aldrig mer');
	await saved(page);

	// The dish from two days back is still voted on on its own page.
	await open(page, '/ratter');
	await page.locator('a.kh-row', { hasText: 'Bönchili' }).click();
	await expect(vote('Bönchili')).toHaveAttribute('aria-label', 'Hur var Bönchili?');

	// Claude's stand-in chooses it for Monday, and the app takes the next dish instead.
	await open(page, '/');
	await page.getByRole('button', { name: 'Föreslå veckan', exact: true }).click();
	await page.locator('dialog.kh-dialog').getByRole('button', { name: 'Hela veckan' }).click();
	await expect(page.getByRole('button', { name: 'Middag måndag: Pytt i panna' })).toBeVisible();
	await expect(page.getByRole('button', { name: /Shakshuka/ })).toHaveCount(0);
});

test('the vote on a checked-off dish leaves its name alone (#215)', async ({ page }) => {
	const { weekStart } = shownWeek(null, swedishToday());
	await page.clock.setFixedTime(new Date(`${weekStart}T12:00:00+01:00`).getTime() + 5 * DAY);
	await open(page, '/');
	const name = 'Långkokt högrevsgryta med rotselleri och pepparrot';
	await writeDay(page, 'lördag', name);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: `Bocka av ${name} (middag lördag)` }).click();
	await saved(page);

	const line = page.locator('.menu-line[data-slot]', { hasText: name });
	const button = line.locator('button.kh-vote');
	await expect(button).toBeVisible();
	const text = (await line.locator('.dish').boundingBox())!;
	const vote = (await button.boundingBox())!;
	expect(text.x + text.width).toBeLessThanOrEqual(vote.x);
});

test('a dish eaten before shows its vote once checked off, to change it (#233)', async ({
	page
}) => {
	// Saturday in the week Veckan shows, so Monday is long past.
	const { weekStart } = shownWeek(null, swedishToday());
	await page.clock.setFixedTime(new Date(`${weekStart}T12:00:00+01:00`).getTime() + 5 * DAY);
	await open(page, '/');
	await writeDay(page, 'måndag', 'Linssoppa');
	await page.keyboard.press('Escape');
	await saved(page);

	// Eaten on weeks before, so no question until it is checked off.
	const vote = page.locator('button.kh-vote[aria-label*="Linssoppa"]');
	const menu = page.getByRole('menu', { name: 'Röst på Linssoppa' });
	await expect(vote).toHaveCount(0);
	const check = page.getByRole('button', { name: 'Bocka av Linssoppa (middag måndag)' });
	await check.click();
	await saved(page);
	await expect(vote).toHaveAttribute('aria-label', 'Hur var Linssoppa?');

	await vote.click();
	await menu.getByRole('menuitemradio', { name: 'Ok' }).click();
	await saved(page);
	await reload(page);
	await expect(vote).toHaveAttribute('data-vote', 'neutral');

	// A tap on the chosen face takes the vote away again, and the check taken back hides it.
	await vote.click();
	await menu.getByRole('menuitemradio', { name: 'Ok' }).click();
	await expect(vote).toHaveAttribute('data-vote', '');
	await saved(page);
	await check.click();
	await saved(page);
	await expect(vote).toHaveCount(0);
});

test('a dish is checked off as eaten, and the check taken back (#212)', async ({ page }) => {
	await open(page, '/');
	await writeDay(page, 'måndag', 'Fiskgratäng');
	await page.keyboard.press('Escape');
	await saved(page);
	await reload(page);

	// An empty day has nothing to check off.
	await page.getByRole('button', { name: /^Middag tisdag/ }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await expect(page.getByRole('button', { name: 'Middag tisdag: tom' })).toBeVisible();
	await expect(page.getByRole('button', { name: /\(middag tisdag\)/ })).toHaveCount(0);
	const loads = countLoads(page);
	const ring = page.getByRole('button', { name: 'Bocka av Fiskgratäng (middag måndag)' });
	await ring.click();
	await expect(ring).toHaveAttribute('aria-pressed', 'true');
	// Eaten, the dish has no pot left to cook it with.
	await expect(page.getByRole('link', { name: 'Laga Fiskgratäng' })).toHaveCount(0);
	await saved(page);
	expect(loads()).toBe(0);
	await reload(page);
	await expect(ring).toHaveAttribute('aria-pressed', 'true');

	// Written anew, the day is no longer eaten.
	await writeDay(page, 'måndag', 'Rester');
	await page.keyboard.press('Escape');
	const again = page.getByRole('button', { name: 'Bocka av Rester (middag måndag)' });
	await expect(again).toHaveAttribute('aria-pressed', 'false');
	await again.click();
	await expect(again).toHaveAttribute('aria-pressed', 'true');
	await again.click();
	await expect(again).toHaveAttribute('aria-pressed', 'false');

	await page.getByRole('button', { name: 'Middag måndag: Rester' }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await expect(page.getByRole('button', { name: 'Middag måndag: tom' })).toBeVisible();
});

test('a dish held still is dragged to another day, and Ångra puts it back (#212)', async ({
	page
}) => {
	await open(page, '/');
	await writeDay(page, 'onsdag', 'Fiskgratäng');
	await page.keyboard.press('Escape');
	await writeDay(page, 'fredag', 'Rester');
	await page.keyboard.press('Escape');
	// An empty day, whatever the tests before left on the week.
	await page.getByRole('button', { name: /^Middag torsdag/ }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await saved(page);
	await reload(page);
	const loads = countLoads(page);
	const day = (name: string) => page.getByRole('button', { name: new RegExp(`^Middag ${name}:`) });

	// Onto a day with a dish, the two swap places, without the day opening for writing.
	// The page stays where it is while the dish is dragged.
	expect(await holdAndDrag(page, day('onsdag'), day('fredag'))).toBe(0);
	await expect(day('onsdag')).toHaveAccessibleName('Middag onsdag: Rester');
	await expect(day('fredag')).toHaveAccessibleName('Middag fredag: Fiskgratäng');
	await expect(page.getByRole('textbox', { name: /^Middag/ })).toHaveCount(0);
	await expect(page.getByText('Fiskgratäng och Rester bytte plats')).toBeVisible();

	// Onto an empty day, the dish moves there, and Ångra moves it back.
	await holdAndDrag(page, day('fredag'), day('torsdag'));
	await expect(day('torsdag')).toHaveAccessibleName('Middag torsdag: Fiskgratäng');
	await expect(day('fredag')).toHaveAccessibleName('Middag fredag: tom');
	// Nothing loads again while dishes are moved (0016). Tapping Ångra below can preload the pot
	// link under the snackbar in the emulated phone, which a finger does not.
	await saved(page);
	expect(loads()).toBe(0);
	await page.getByRole('button', { name: 'Ångra' }).click();
	await expect(day('fredag')).toHaveAccessibleName('Middag fredag: Fiskgratäng');
	await expect(day('torsdag')).toHaveAccessibleName('Middag torsdag: tom');

	// Dragged sideways, the dish does not swipe to the next view.
	await holdAndDrag(page, day('fredag'), { dx: -120, dy: 0 });
	await expect(page).toHaveURL(/\/(\?vecka=[\d-]+)?$/);

	await reload(page);
	await expect(day('onsdag')).toHaveAccessibleName('Middag onsdag: Rester');
	await expect(day('fredag')).toHaveAccessibleName('Middag fredag: Fiskgratäng');

	for (const name of ['onsdag', 'fredag']) {
		await day(name).click();
		await page.getByRole('button', { name: 'Töm raden' }).click();
		await expect(day(name)).toHaveAccessibleName(`Middag ${name}: tom`);
	}
});

test('the pot on a dish opens it for cooking that day, and a tap still writes', async ({
	page
}) => {
	await open(page, '/');
	// Enter goes on to the next day, which is left again.
	await writeDay(page, 'onsdag', 'Fiskgratäng');
	await page.keyboard.press('Escape');
	await writeDay(page, 'torsdag', 'Rester');
	await page.keyboard.press('Escape');
	await saved(page);
	await reload(page);

	// A tap on the dish opens the day for writing, as before.
	const dish = page.getByRole('button', { name: 'Middag onsdag: Fiskgratäng' });
	await dish.click();
	await expect(page.getByRole('textbox', { name: 'Middag onsdag' })).toBeVisible();
	await page.keyboard.press('Escape');

	// A line without a dish has no pot, and the tip of the held finger is gone (#174).
	await expect(page.getByRole('link', { name: 'Laga Rester' })).toHaveCount(0);
	await expect(page.getByText('Håll kvar fingret för att laga rätten')).toHaveCount(0);

	await page.getByRole('link', { name: 'Laga Fiskgratäng' }).click();
	await expect(page).toHaveURL(/\/ratter\/1\/laga\?vecka=[\d-]+&dag=3$/);
	await expect(page.getByText('Laga · onsdag')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fiskgratäng');
	await expect(page.getByRole('textbox')).toHaveCount(0);

	// Back goes to the same week on Veckan.
	await page.getByRole('link', { name: 'Tillbaka' }).click();
	await expect(page).toHaveURL(/\/\?vecka=\d{4}-\d{2}-\d{2}$/);
	await expect(page.getByRole('button', { name: 'Middag onsdag: Fiskgratäng' })).toBeVisible();

	for (const day of ['onsdag', 'torsdag']) {
		await page.getByRole('button', { name: new RegExp(`^Middag ${day}:`) }).click();
		await page.getByRole('button', { name: 'Töm raden' }).click();
		await expect(page.getByRole('button', { name: `Middag ${day}: tom` })).toBeVisible();
	}
});

const DAY = 24 * 60 * 60 * 1000;

/** Where the text of an element starts, inside its padding. */
async function textTop(locator: Locator) {
	return locator.evaluate((el) => {
		const box = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		// On the page, not the screen: focusing the field may scroll it up into view, which is no jump.
		return {
			x: box.left + scrollX + parseFloat(style.paddingLeft),
			y: box.top + scrollY + parseFloat(style.paddingTop)
		};
	});
}

test('a day keeps at most a dish name, even when a whole page is pasted in', async ({ page }) => {
	await open(page, '/');
	const pasted = `Kycklinggryta ${'med mycket text från en receptsida '.repeat(10)}`;
	const kept = page.getByRole('button', {
		name: `Middag fredag: ${pasted.slice(0, 100).trim()}`,
		exact: true
	});
	// Not writeDay(), which waits for the whole text: it shows only until the server has answered.
	await page.getByRole('button', { name: /^Middag fredag/ }).click();
	await page.getByRole('textbox', { name: 'Middag fredag' }).fill(pasted);
	await page.keyboard.press('Enter');
	await expect(kept).toBeVisible();
	await page.keyboard.press('Escape');
	await reload(page);
	await expect(kept).toBeVisible();

	await page.getByRole('button', { name: /^Middag fredag:/ }).click();
	await page.getByRole('button', { name: 'Töm raden' }).click();
	await expect(page.getByRole('button', { name: 'Middag fredag: tom' })).toBeVisible();
});
