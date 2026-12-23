import { describe, expect, it } from 'vitest';
import { useTestDb } from '../../../../test/d1';
import { DEFAULT_SETTINGS, favouriteWeeks, readSwitch } from '../../household';
import {
	createPerson,
	deletePerson,
	getPerson,
	getSettings,
	listPeople,
	saveSettings,
	updatePerson
} from './household';

let db: D1Database;
useTestDb((test) => (db = test));

describe('people', () => {
	it('are added, changed and removed, in the order they were added', async () => {
		const kim = await createPerson(db, { name: ' Kim ', requirements: ' Äter inte fisk\n' });
		const sam = await createPerson(db, { name: 'Sam', requirements: '' });
		expect(await listPeople(db)).toEqual([
			{ id: kim, name: 'Kim', requirements: 'Äter inte fisk' },
			{ id: sam, name: 'Sam', requirements: '' }
		]);

		expect(await updatePerson(db, sam, { name: 'Sam', requirements: 'Vegetarian' })).toBe(true);
		expect(await getPerson(db, sam)).toEqual({ id: sam, name: 'Sam', requirements: 'Vegetarian' });

		await deletePerson(db, kim);
		expect((await listPeople(db)).map((p) => p.name)).toEqual(['Sam']);
	});

	it('cannot be saved without a name', async () => {
		await expect(createPerson(db, { name: '  ', requirements: '' })).rejects.toThrow();
	});

	it('that do not exist are not changed', async () => {
		expect(await updatePerson(db, 999, { name: 'Noa', requirements: '' })).toBe(false);
		expect(await getPerson(db, 999)).toBeNull();
	});
});

describe('settings', () => {
	it('have defaults until saved', async () => {
		expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
	});

	it('are saved one at a time and read back', async () => {
		await saveSettings(db, { menuRules: ' Fisk en gång i veckan. ' });
		await saveSettings(db, { newDishesPerWeek: 0, lunchboxExtraPortions: 1 });
		await saveSettings(db, { newDishesPerWeek: 3 });
		await saveSettings(db, { repeatWeeks: 6, favouriteRepeatWeeks: 1 });
		await saveSettings(db, { memberPrices: false });
		await saveSettings(db, { textListColumns: ['amount', 'text'] });
		expect(await getSettings(db)).toEqual({
			menuRules: 'Fisk en gång i veckan.',
			newDishesPerWeek: 3,
			lunchboxExtraPortions: 1,
			repeatWeeks: 6,
			favouriteRepeatWeeks: 1,
			memberPrices: false,
			textListColumns: ['amount', 'text']
		});
		await saveSettings(db, { memberPrices: true });
		expect((await getSettings(db)).memberPrices).toBe(true);
	});

	it('out of range are refused', async () => {
		await expect(saveSettings(db, { newDishesPerWeek: 4 })).rejects.toThrow(RangeError);
		await expect(saveSettings(db, { newDishesPerWeek: 1.5 })).rejects.toThrow(RangeError);
		await expect(saveSettings(db, { lunchboxExtraPortions: 3 })).rejects.toThrow(RangeError);
		await expect(saveSettings(db, { repeatWeeks: 0 })).rejects.toThrow(RangeError);
		await expect(saveSettings(db, { repeatWeeks: 13 })).rejects.toThrow(RangeError);
		await expect(saveSettings(db, { favouriteRepeatWeeks: 0 })).rejects.toThrow(RangeError);
		expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
	});

	it('stored out of range are read as their default', async () => {
		await db
			.prepare("INSERT INTO setting (key, value) VALUES ('new_dishes_per_week', 'många')")
			.run();
		expect((await getSettings(db)).newDishesPerWeek).toBe(DEFAULT_SETTINGS.newDishesPerWeek);
	});

	it('for the text list are read without what is unknown, twice or lacks the name', async () => {
		const store = (value: string) =>
			db
				.prepare("INSERT OR REPLACE INTO setting (key, value) VALUES ('text_list_columns', ?)")
				.bind(value)
				.run();
		await store('amount,weight,text,amount');
		expect((await getSettings(db)).textListColumns).toEqual(['amount', 'text']);
		await store('amount');
		expect((await getSettings(db)).textListColumns).toEqual(['text', 'amount']);
		await expect(saveSettings(db, { textListColumns: ['amount'] })).rejects.toThrow(RangeError);
	});

	it('for the text list keep an amount left out before the columns had an order', async () => {
		await db.prepare("INSERT INTO setting (key, value) VALUES ('text_list_amount', 'false')").run();
		expect((await getSettings(db)).textListColumns).toEqual(['text']);
		await saveSettings(db, { textListColumns: ['text', 'amount'] });
		expect((await getSettings(db)).textListColumns).toEqual(['text', 'amount']);
	});

	it('that are on or off are refused as anything else', async () => {
		await expect(saveSettings(db, { memberPrices: readSwitch('nja') })).rejects.toThrow(RangeError);
		await saveSettings(db, { memberPrices: readSwitch('false') });
		expect((await getSettings(db)).memberPrices).toBe(false);
	});

	it('are read with a favourite waiting at most as long as other dishes', async () => {
		await saveSettings(db, { repeatWeeks: 2, favouriteRepeatWeeks: 3 });
		expect(await getSettings(db)).toMatchObject({ repeatWeeks: 2, favouriteRepeatWeeks: 2 });
	});

	it('let a favourite wait at most as long as other dishes', () => {
		expect(favouriteWeeks({ ...DEFAULT_SETTINGS, repeatWeeks: 4, favouriteRepeatWeeks: 2 })).toBe(
			2
		);
		expect(favouriteWeeks({ ...DEFAULT_SETTINGS, repeatWeeks: 2, favouriteRepeatWeeks: 3 })).toBe(
			2
		);
	});
});
