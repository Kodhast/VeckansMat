import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answering, failing, message, reason } from '../../../../test/claude';
import { useTestDb } from '../../../../test/d1';
import { siteFetch } from '../../../../test/offer-sites.mjs';
import { groupOf, itemKey, type ChooseStep, type CoopProduct } from '../../coop';
import { ClaudeLimitError, type Ask } from '../claude/claude';
import type { Wanted } from '../claude/coop-prompt';
import {
	chooseByHand,
	findProducts,
	getCoopChoices,
	getCoopStore,
	productsOf,
	saveCoopStore,
	savedChoices,
	saveDepartment
} from '../db/coop';
import { saveSettings } from '../db/household';
import { askProducts, chooseStep, doubt, lookAtCoop } from './choose';
import { CoopError, StoreLostError, type CoopShop } from './pages';
import { madeUpShop } from './shop';

let db: D1Database;
useTestDb((test) => (db = test));
afterEach(() => vi.restoreAllMocks());

const NOW = new Date('2026-10-26T10:00:00Z');
const WEEK = '2026-10-26';
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

const LOK = '/varor/frukt-gronsaker/lok';
const BROD = '/varor/brod/matbrod';
const shop = () => madeUpShop(siteFetch() as typeof fetch);

const onion: Wanted = { text: 'Gul lök', amount: '2 st' };
const bread: Wanted = { text: 'Bröd', amount: null };

const productsNamed = (...names: string[]): CoopProduct[] =>
	names.map((name, i) => ({
		ean: `200000000000${i}`,
		name,
		brand: '',
		size: '',
		price: '20 kr',
		image: null,
		offers: []
	}));

/** Claude, which finds onions first on the shelf of onions and is unsure of the bread. */
const claude = () =>
	vi.fn<Ask>(async (params) => {
		const text = (params.messages[0].content as { text: string }[])[0].text;
		const [material, wanted] = text.split('<rows>');
		const rows = [...wanted.matchAll(/^(\d+)\. ([^·\n]+)/gm)].map(([, n, name]) => {
			const row = Number(n);
			const place = /lök/i.test(name) ? 1 : /bröd/i.test(name) ? 2 : 0;
			if (material.includes('<departments>')) return { row, departments: place ? [place] : [] };
			const line = place && new RegExp(`^(\\d+)\\. ${place === 1 ? 'Gul lök' : 'Rågbröd'}`, 'm');
			const product = line ? Number(line.exec(material)?.[1] ?? 0) : 0;
			return { row, product, sure: place === 1, reason: place === 2 ? 'Ni skrev bara bröd' : '' };
		});
		return message({ rows });
	});

/** Takes steps until it is done, and answers with them. */
async function chooseAll(items: Wanted[], ask: Ask, from = shop(), week = WEEK, now = NOW) {
	const steps: ChooseStep['step'][] = [];
	for (let i = 0; i < 10; i++) {
		const { step } = await chooseStep(db, from, ask, week, items, now);
		steps.push(step);
		if (step === 'done') return steps;
	}
	throw new Error(`Never done: ${steps}`);
}

const choicesOf = async (items: Wanted[], week = WEEK) =>
	new Map(
		(
			await getCoopChoices(
				db,
				items.map((i) => itemKey(i.text)),
				week
			)
		).map((c) => [c.item, c])
	);

describe('choosing products', () => {
	beforeEach(async () => saveCoopStore(db, '12345', await shop().findStore('12345'), NOW));

	it('goes from departments to pages to products, and remembers them', async () => {
		const ask = claude();
		const items = [onion, bread, { text: 'Raketbränsle', amount: null }];
		expect(await chooseAll(items, ask)).toEqual(['departments', 'read', 'pick', 'done']);
		const choices = await choicesOf(items);
		expect(choices.get('gul lök')).toMatchObject({
			product: { ean: '2000000000011', price: '14,95 kr/kg' },
			reason: '',
			isNew: true
		});
		expect(groupOf(choices.get('bröd'))).toBe('check');
		expect(groupOf(choices.get('raketbränsle'))).toBe('none');

		// Next week nothing is asked about again but what was not found.
		ask.mockClear();
		expect(await chooseAll([onion, bread], ask, shop(), '2026-11-02', later(3))).toEqual(['done']);
		expect(ask).not.toHaveBeenCalled();
		expect((await choicesOf([onion], '2026-11-02')).get('gul lök')).toMatchObject({ isNew: false });
		expect((await chooseAll(items, ask, shop(), '2026-11-02', later(3)))[0]).toBe('departments');
	});

	it("keeps the household's own choice, also of nothing", async () => {
		await chooseAll([onion, bread], claude());
		expect(await chooseByHand(db, WEEK, 'bröd', '2000000000059', NOW)).toBe(true);
		expect(await chooseByHand(db, WEEK, 'gul lök', null, NOW)).toBe(true);
		expect(await chooseByHand(db, WEEK, 'bröd', '9999999999999', NOW)).toBe(false);
		expect(await chooseAll([onion, bread], claude(), shop(), '2026-11-02')).toEqual(['done']);
		const choices = await choicesOf([onion, bread]);
		expect(choices.get('bröd')).toMatchObject({
			product: { name: 'Formfranska' },
			reason: '',
			byHand: true
		});
		expect(choices.get('gul lök')).toMatchObject({ product: null, byHand: true });
	});

	it('keeps a choice made by hand while Claude was choosing', async () => {
		await chooseStep(db, shop(), claude(), WEEK, [bread], NOW);
		await chooseStep(db, shop(), claude(), WEEK, [bread], NOW);
		const answer = claude();
		const slow: Ask = async (params) => {
			await chooseByHand(db, WEEK, 'bröd', '2000000000059', NOW);
			return answer(params);
		};
		await chooseStep(db, shop(), slow, WEEK, [bread], NOW);
		expect((await choicesOf([bread])).get('bröd')).toMatchObject({
			product: { name: 'Formfranska' },
			byHand: true
		});
	});

	it('reads prices again the week after, and says when a product is gone', async () => {
		await chooseAll([onion, bread], claude());
		const pages = siteFetch((url: string) =>
			url.endsWith(LOK)
				? Response.json({
						results: {
							items: [
								{
									ean: '2000000000011',
									name: 'Gul lök',
									salesUnit: 'Vikt',
									salesPriceData: { b2cPrice: 16 }
								}
							]
						}
					})
				: url.endsWith(BROD)
					? Response.json({ results: { items: [] } })
					: undefined
		);
		const ask = claude();
		const steps = await chooseAll(
			[onion, bread],
			ask,
			madeUpShop(pages as typeof fetch),
			'2026-11-02',
			later(8)
		);
		expect(steps).toEqual(['read', 'done']);
		expect(ask).not.toHaveBeenCalled();
		const choices = await choicesOf([onion, bread], '2026-11-02');
		expect(choices.get('gul lök')).toMatchObject({ product: { price: '16 kr/kg' }, reason: '' });
		// It keeps its number, and is never swapped without a word.
		expect(choices.get('bröd')).toMatchObject({
			product: { ean: '2000000000042' },
			reason: 'Syns inte längre på Coops sida'
		});
	});

	describe('a product no longer on Coop’s page (#309)', () => {
		const RYE = '2000000000042';
		const GONE = 'Syns inte längre på Coops sida';
		const shown = async () => (await getCoopChoices(db, ['bröd'], WEEK, NOW))[0];
		const rye = (price: string) => [{ ...productsNamed('Rågbröd skivat')[0], ean: RYE, price }];
		/** Claude chose the rye bread, which then went from the page. */
		beforeEach(async () => {
			await chooseAll([bread], claude());
			await saveDepartment(db, BROD, productsNamed('Limpa'), NOW);
			expect(await shown()).toMatchObject({ reason: GONE, isUnseen: true });
		});

		it('can be kept, and is not asked about again', async () => {
			expect(await chooseByHand(db, WEEK, 'bröd', RYE, NOW, true)).toBe(true);
			const kept = {
				product: { ean: RYE, name: 'Rågbröd skivat', price: '24,90 kr' },
				reason: '',
				byHand: true,
				// The price is not this week's, but there is none to fetch.
				isUnseen: true,
				isOld: false
			};
			expect(await shown()).toMatchObject(kept);
			expect(groupOf(await shown())).toBe('new');
			await saveDepartment(db, BROD, productsNamed('Limpa'), NOW);
			expect(await shown()).toMatchObject(kept);
			expect((await chooseAll([bread], claude(), shop(), '2026-11-02')).at(-1)).toBe('done');
		});

		it('has the price of now when it is seen again, and stays kept', async () => {
			await chooseByHand(db, WEEK, 'bröd', RYE, NOW, true);
			await saveDepartment(db, BROD, rye('30 kr'), NOW);
			expect(await shown()).toMatchObject({ product: { price: '30 kr' }, isUnseen: false });
			await chooseByHand(db, WEEK, 'bröd', RYE, NOW, true);
			await saveDepartment(db, BROD, productsNamed('Limpa'), NOW);
			expect(await shown()).toMatchObject({ reason: '', isUnseen: true });
		});

		it('is asked about again once another has been chosen', async () => {
			await chooseByHand(db, WEEK, 'bröd', RYE, NOW, true);
			await saveDepartment(db, BROD, [...rye('30 kr'), ...productsNamed('Limpa')], NOW);
			await chooseByHand(db, WEEK, 'bröd', productsNamed('Limpa')[0].ean, NOW);
			await saveDepartment(db, BROD, rye('30 kr'), NOW);
			expect(await shown()).toMatchObject({ product: { name: 'Limpa' }, reason: GONE });
		});

		it('is still asked about when it was chosen on a phone that had not seen it was gone', async () => {
			expect(await chooseByHand(db, WEEK, 'bröd', RYE, NOW)).toBe(true);
			expect(await shown()).toMatchObject({ reason: GONE, byHand: true });
		});

		it('can be changed to no product once kept', async () => {
			await chooseByHand(db, WEEK, 'bröd', RYE, NOW, true);
			expect(await chooseByHand(db, WEEK, 'bröd', null, NOW)).toBe(true);
			expect(await shown()).toMatchObject({ product: null, isUnseen: false });
		});

		it('cannot be chosen for another item, nor another product not read', async () => {
			expect(await chooseByHand(db, WEEK, 'gul lök', RYE, NOW)).toBe(false);
			expect(await chooseByHand(db, WEEK, 'bröd', '9999999999999', NOW)).toBe(false);
			expect(await shown()).toMatchObject({ product: { ean: RYE }, reason: GONE });
		});
	});

	it('keeps a product chosen again before the new store is read, and says when it is not there', async () => {
		await chooseAll([bread], claude());
		const store = await shop().findStore('12345');
		await saveCoopStore(db, '54321', { ...store, id: '900002' }, NOW);
		const shown = async () => (await getCoopChoices(db, ['bröd'], WEEK, NOW))[0];
		expect(await chooseByHand(db, WEEK, 'bröd', '2000000000042', NOW)).toBe(true);
		expect(await shown()).toMatchObject({ reason: '', isOld: true, isUnseen: false });
		await saveDepartment(db, BROD, productsNamed('Limpa'), NOW);
		expect(await shown()).toMatchObject({ reason: 'Syns inte längre på Coops sida' });
	});

	it('is another item when its text is changed', async () => {
		await chooseAll([bread], claude());
		expect((await choicesOf([{ text: 'Knäckebröd', amount: null }])).size).toBe(0);
	});

	it('says why when Coop does not answer, and goes on with what was read', async () => {
		const ask = claude();
		await chooseStep(db, shop(), ask, WEEK, [onion, bread], NOW);
		const silent: CoopShop = {
			...shop(),
			readDepartments: async (_, paths, onread) => {
				for (const path of paths) await onread(path, null);
			}
		};
		await expect(chooseStep(db, silent, ask, WEEK, [onion, bread], NOW)).rejects.toThrow(
			'Coop svarade inte'
		);
		// Not asked for again at once.
		await expect(chooseStep(db, silent, ask, WEEK, [onion, bread], NOW)).rejects.toThrow(
			'Några av Coops avdelningar'
		);
		expect(await chooseAll([onion, bread], ask, shop(), WEEK, later(1))).toEqual([
			'read',
			'pick',
			'done'
		]);
	});

	it('chooses from the departments that could be read', async () => {
		const half: CoopShop = {
			...shop(),
			readDepartments: (store, paths, onread) =>
				shop().readDepartments(store, paths, (path, products) =>
					onread(path, path === BROD ? null : products)
				)
		};
		const ask = claude();
		const steps = [];
		for (let i = 0; i < 3; i++)
			steps.push((await chooseStep(db, half, ask, WEEK, [onion, bread], NOW)).step);
		expect(steps).toEqual(['departments', 'read', 'pick']);
		expect([...(await choicesOf([onion, bread])).keys()]).toEqual(['gul lök']);
		await expect(chooseStep(db, half, ask, WEEK, [onion, bread], NOW)).rejects.toThrow(CoopError);
	});

	describe('an item that may be in two departments, when one of them does not answer (#308)', () => {
		const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);
		const fish: Wanted = { text: 'Torskfilé', amount: null };
		const rye: Wanted = { text: 'Rågbröd', amount: null };
		/** The made-up shop, where the departments in `silent` cannot be read. */
		const shopWithout = (...silent: string[]) => ({
			...shop(),
			readDepartments: vi.fn<CoopShop['readDepartments']>((store, paths, onread) =>
				shop().readDepartments(store, paths, (path, products) =>
					onread(path, silent.includes(path) ? null : products)
				)
			)
		});
		/** Claude, which looks for everything among both onions and bread, and finds it by its name. */
		const everywhere = () =>
			vi.fn<Ask>(async (params) => {
				const text = (params.messages[0].content as { text: string }[])[0].text;
				const [material, wanted] = text.split('<rows>');
				const rows = [...wanted.matchAll(/^(\d+)\. ([^·\n]+)/gm)].map(([, n, name]) => {
					const row = Number(n);
					if (material.includes('<departments>')) return { row, departments: [1, 2] };
					const line = new RegExp(`^(\\d+)\\. ${name.trim()}`, 'mi').exec(material);
					return { row, product: Number(line?.[1] ?? 0), sure: true, reason: '' };
				});
				return message({ rows });
			});
		/** Takes steps until it is done, or stops with why. */
		async function steps(items: Wanted[], ask: Ask, from: CoopShop, now: Date) {
			const taken: string[] = [];
			try {
				while (taken.at(-1) !== 'done' && taken.length < 10)
					taken.push((await chooseStep(db, from, ask, WEEK, items, now)).step);
			} catch (e) {
				if (!(e instanceof CoopError)) throw e;
				taken.push(e.message);
			}
			return taken;
		}
		const SOME_UNREAD = expect.stringContaining('Några av Coops avdelningar');

		it('is not chosen yet, while the others are, and Claude is asked once', async () => {
			const ask = everywhere();
			const half = shopWithout(LOK);
			expect(await steps([fish, rye], ask, half, NOW)).toEqual([
				'departments',
				'read',
				'pick',
				SOME_UNREAD
			]);
			const choices = await choicesOf([fish, rye]);
			expect(groupOf(choices.get('torskfilé'))).toBe('waiting');
			expect(choices.get('rågbröd')?.product?.name).toMatch(/^Rågbröd/);

			// Opened again at once: neither Claude nor Coop is asked.
			expect(await steps([fish, rye], ask, half, minutes(5))).toEqual([SOME_UNREAD]);
			expect(ask).toHaveBeenCalledTimes(2);
			expect(half.readDepartments).toHaveBeenCalledOnce();
		});

		it('is looked for again once the department answers', async () => {
			const ask = everywhere();
			const item = { text: 'Gul lök', amount: null };
			await steps([item], ask, shopWithout(LOK), NOW);
			expect((await choicesOf([item])).size).toBe(0);
			expect(await steps([item], ask, shop(), minutes(11))).toEqual(['read', 'pick', 'done']);
			expect((await choicesOf([item])).get('gul lök')?.product?.name).toMatch(/^Gul lök/);
		});

		it('is not found once the department answers without it', async () => {
			await steps([fish], everywhere(), shopWithout(LOK), NOW);
			await steps([fish], everywhere(), shop(), minutes(11));
			expect(groupOf((await choicesOf([fish])).get('torskfilé'))).toBe('none');
		});

		it('is not found once the department has failed twice, ten minutes apart', async () => {
			const ask = everywhere();
			const half = shopWithout(LOK);
			await steps([fish], ask, half, NOW);
			expect(await steps([fish], ask, half, minutes(11))).toEqual(['read', 'pick', 'done']);
			expect(groupOf((await choicesOf([fish])).get('torskfilé'))).toBe('none');
			// Where to look, and once among the bread.
			expect(ask).toHaveBeenCalledTimes(2);
			expect(half.readDepartments).toHaveBeenCalledTimes(2);
		});

		it('does not count a failure from weeks ago', async () => {
			await saveDepartment(db, LOK, null, later(-15));
			expect((await steps([fish], everywhere(), shopWithout(LOK), NOW)).at(-1)).toEqual(
				SOME_UNREAD
			);
			expect((await choicesOf([fish])).size).toBe(0);
		});

		it('counts two phones that fail at once as one failure', async () => {
			await steps([fish], everywhere(), shopWithout(LOK), NOW);
			await saveDepartment(db, LOK, null, minutes(1));
			expect(await steps([fish], everywhere(), shopWithout(LOK), minutes(2))).toEqual([
				SOME_UNREAD
			]);
		});

		it('is not found when the other department is gone from Coop', async () => {
			await steps([fish], everywhere(), shopWithout(LOK), NOW);
			const store = (await getCoopStore(db))!;
			const departments = store.departments.filter((d) => d.path !== LOK);
			await saveCoopStore(db, '12345', { ...store, departments }, NOW);
			expect(await steps([fish], everywhere(), shop(), minutes(1))).toEqual(['pick', 'done']);
			expect(groupOf((await choicesOf([fish])).get('torskfilé'))).toBe('none');
		});

		it('is not chosen yet when a department was read only the week before', async () => {
			await steps([rye], everywhere(), shop(), NOW);
			const nextWeek = later(7);
			const ask = everywhere();
			const half = shopWithout(LOK);
			expect((await steps([fish], ask, half, nextWeek)).at(-1)).toEqual(SOME_UNREAD);
			expect((await choicesOf([fish])).size).toBe(0);
			const after = new Date(nextWeek.getTime() + 11 * 60_000);
			expect((await steps([fish], ask, half, after)).at(-1)).toBe('done');
			expect(groupOf((await choicesOf([fish])).get('torskfilé'))).toBe('none');
		});

		it('says that Coop does not answer also the second time, when only prices are old', async () => {
			await steps([rye], everywhere(), shop(), NOW);
			for (const at of [0, 11]) {
				const now = new Date(later(7).getTime() + at * 60_000);
				expect(await steps([rye], everywhere(), shopWithout(LOK, BROD), now)).toEqual([
					'Coop svarade inte. Försök igen om en stund.'
				]);
			}
		});

		it('is still waiting when Coop has not answered at all', async () => {
			const silent = shopWithout(LOK, BROD);
			for (const at of [0, 11, 22]) await steps([fish], everywhere(), silent, minutes(at));
			expect((await choicesOf([fish])).size).toBe(0);
		});
	});

	it('finds the store again when its cookies are too old or no longer give it', async () => {
		const ask = claude();
		await chooseStep(db, shop(), ask, WEEK, [onion], NOW);
		const real = shop();
		const findStore = vi.fn(real.findStore);
		const readDepartments = vi
			.fn(real.readDepartments)
			.mockRejectedValueOnce(new StoreLostError(LOK));
		const nextDay = later(1);
		const steps = await chooseAll([onion], ask, { findStore, readDepartments }, WEEK, nextDay);
		expect(steps).toEqual(['read', 'read', 'pick', 'done']);
		expect(findStore).toHaveBeenCalledExactlyOnceWith('12345');

		await chooseAll([onion], ask, { findStore, readDepartments }, WEEK, later(40));
		expect(findStore).toHaveBeenCalledTimes(2);
		expect((await getCoopStore(db))?.foundAt).toBe(later(40).toISOString());
	});

	it('does not look for a store just found again, but leaves the department be', async () => {
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		const findStore = vi.fn(shop().findStore);
		const readDepartments = vi.fn().mockRejectedValue(new StoreLostError(LOK));
		const step = () => chooseStep(db, { findStore, readDepartments }, claude(), WEEK, [onion], NOW);
		await expect(step()).rejects.toThrow('Coop svarade inte');
		await expect(step()).rejects.toThrow('Några av Coops avdelningar');
		expect(readDepartments).toHaveBeenCalledOnce();
		expect(findStore).not.toHaveBeenCalled();
	});

	it('looks elsewhere when a department is gone, and says so of what was chosen there', async () => {
		await chooseAll([bread], claude());
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		const store = await shop().findStore('12345');
		await saveCoopStore(
			db,
			'12345',
			{ ...store, departments: [{ path: '/varor/gront/lokar', name: 'Lökar' }] },
			NOW
		);
		expect((await choicesOf([bread])).get('bröd')).toMatchObject({
			reason: 'Syns inte längre på Coops sida',
			isOld: false
		});
		const ask = claude();
		expect((await chooseStep(db, shop(), ask, WEEK, [onion], NOW)).step).toBe('departments');
		expect((await savedChoices(db, ['gul lök']))[0].departments).toEqual(['/varor/gront/lokar']);
	});

	it('asks again about an item left out when Claude says where to look', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const none = answering({ rows: [] });
		expect(await reason(chooseStep(db, shop(), none, WEEK, [onion], NOW))).toBe('failed');
		const half = answering({ rows: [{ row: 1, departments: [1] }] });
		await chooseStep(db, shop(), half, WEEK, [onion, bread], NOW);
		expect((await savedChoices(db, null)).map((c) => c.item)).toEqual(['gul lök']);
		// Left out once more, it is as one Coop does not have, and the others go on.
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await chooseStep(db, shop(), none, WEEK, [onion, bread], NOW);
		expect(await chooseAll([onion, bread], claude())).toEqual(['read', 'pick', 'done']);
		expect((await choicesOf([bread])).get('bröd')).toMatchObject({ product: null });
	});

	it('keeps nothing read in a store that was changed meanwhile', async () => {
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		const store = await shop().findStore('12345');
		const readDepartments: CoopShop['readDepartments'] = async (...args) => {
			await saveCoopStore(db, '54321', { ...store, id: '900002' }, NOW);
			await shop().readDepartments(...args);
		};
		await chooseStep(db, { ...shop(), readDepartments }, claude(), WEEK, [onion], NOW);
		expect((await productsOf(db, [LOK])).size).toBe(0);
	});

	it.each([new CoopError('Coop svarade inte'), new StoreLostError(LOK)])(
		'keeps nothing of it either when the reading then stops: %s',
		async (stop) => {
			await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
			const store = await shop().findStore('12345');
			const readDepartments = vi.fn<CoopShop['readDepartments']>(async (...args) => {
				await saveCoopStore(db, '54321', { ...store, id: '900002' }, later(1));
				await shop().readDepartments(...args);
				throw stop;
			});
			const from = { ...shop(), readDepartments };
			await chooseStep(db, from, claude(), WEEK, [onion], later(1)).catch(() => {});
			expect(readDepartments).toHaveBeenCalledOnce();
			expect((await productsOf(db, [LOK])).size).toBe(0);
		}
	);

	it('says that a price is old the week after, and when the store is another', async () => {
		await chooseAll([onion], claude());
		const isOld = async (now: Date) => (await getCoopChoices(db, null, WEEK, now))[0].isOld;
		expect(await isOld(later(6))).toBe(false);
		expect(await isOld(later(8))).toBe(true);
		// From midnight in Sweden before Monday, which is 23 the day before in UTC.
		expect(await isOld(new Date('2026-11-01T22:59:59Z'))).toBe(false);
		expect(await isOld(new Date('2026-11-01T23:00:00Z'))).toBe(true);
		const store = await shop().findStore('12345');
		await saveCoopStore(db, '54321', { ...store, id: '900002' }, NOW);
		expect(await isOld(NOW)).toBe(true);
	});

	it('chooses for new items before it reads new prices for the others', async () => {
		await chooseAll([onion], claude());
		const readDepartments = vi.fn(shop().readDepartments);
		const from = { ...shop(), readDepartments };
		await chooseAll([onion, bread], claude(), from, '2026-11-02', later(8));
		expect(readDepartments.mock.calls.flatMap(([, paths]) => paths)).toEqual([BROD, LOK]);
	});

	it('keeps a postcode written in while the store was looked for', async () => {
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		const store = await shop().findStore('12345');
		const findStore = async () => {
			await saveCoopStore(db, '54321', { ...store, id: '900002' }, later(40));
			return store;
		};
		await chooseStep(db, { ...shop(), findStore }, claude(), WEEK, [onion], later(40));
		expect(await getCoopStore(db)).toMatchObject({ postcode: '54321', id: '900002' });
	});

	it('says whether Claude failed or the cap is spent, and saves nothing', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const step = (ask: Ask) => reason(chooseStep(db, shop(), ask, WEEK, [onion], NOW));
		expect(await step(failing(new Error('nere')))).toBe('failed');
		expect((await choicesOf([onion])).size).toBe(0);
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		await chooseStep(db, shop(), claude(), WEEK, [onion], NOW);
		// An answer without a single row would be asked for again for ever.
		expect(await step(answering({ rows: [] }))).toBe('failed');
	});
});

describe('looking at Coop for what is searched for', () => {
	const FILE = '/varor/fisk/file';
	const FOUND = new Date('2026-10-26T08:00:00Z');
	beforeEach(async () => saveCoopStore(db, '12345', await shop().findStore('12345'), FOUND));

	/** Claude, which says that it is in the departments of these numbers. */
	const placing = (...departments: number[]) => answering({ rows: [{ row: 1, departments }] });
	const named = async (...words: string[]) =>
		(await findProducts(db, '', words, 30)).map((p) => p.name);

	it('reads the departments Claude says, but none read this week', async () => {
		await saveDepartment(db, LOK, [], NOW);
		const pages = siteFetch();
		const look = (now: Date) =>
			lookAtCoop(db, madeUpShop(pages as typeof fetch), placing(1, 3), 'fryst torskfilé', now);
		await look(NOW);
		expect(pages.asked).toEqual([`https://www.coop.se/handla${FILE}`]);
		expect(await named('torskfilé')).toEqual(['Torskfilé']);
		await look(later(1));
		expect(pages.asked).toHaveLength(1);
	});

	it('reads nothing when Coop has no such department', async () => {
		const pages = siteFetch();
		await lookAtCoop(db, madeUpShop(pages as typeof fetch), placing(), 'raketbränsle', NOW);
		expect(pages.asked).toEqual([]);
	});

	it('finds a lost store again, and then reads', async () => {
		let isLost = true;
		const from: CoopShop = {
			...shop(),
			findStore: vi.fn(shop().findStore),
			readDepartments: async (...args) => {
				if (isLost) {
					isLost = false;
					throw new StoreLostError(FILE);
				}
				return shop().readDepartments(...args);
			}
		};
		await lookAtCoop(db, from, placing(3), 'torskfilé', NOW);
		expect(from.findStore).toHaveBeenCalledOnce();
		expect(await named('torskfilé')).toEqual(['Torskfilé']);
	});

	it('says why when Coop or Claude does not answer', async () => {
		const silent = madeUpShop(
			siteFetch((url: string) =>
				url.endsWith(FILE) ? new Response('Nekad', { status: 403 }) : undefined
			) as typeof fetch
		);
		// Also when another department was read before.
		await saveDepartment(db, LOK, [], NOW);
		expect(await lookAtCoop(db, silent, placing(1, 3), 'torskfilé', NOW)).toBe(false);
		// And when its prices are old, as it may have got the product since.
		await saveDepartment(db, FILE, [], NOW);
		expect(await lookAtCoop(db, silent, placing(3), 'torskfilé', later(10))).toBe(false);
		await saveDepartment(db, LOK, [], NOW);
		expect(await lookAtCoop(db, shop(), placing(1), 'torskfilé', NOW)).toBe(true);
		const failed = (error: Error) => reason(lookAtCoop(db, shop(), failing(error), 'lök', NOW));
		expect(await failed(new Error('nät'))).toBe('failed');
		expect(await failed(new ClaudeLimitError())).toBe('limit');
	});

	it('reads the others when one department does not show the store', async () => {
		await saveCoopStore(db, '12345', await shop().findStore('12345'), NOW);
		const from: CoopShop = {
			...shop(),
			readDepartments: async (store, paths, onread) => {
				if (paths.includes(LOK)) throw new StoreLostError(LOK);
				return shop().readDepartments(store, paths, onread);
			}
		};
		expect(await lookAtCoop(db, from, placing(1, 3), 'torskfilé', NOW)).toBe(false);
		expect(await named('torskfilé')).toEqual(['Torskfilé']);
	});

	it('does not read a department that is gone when the store is found again', async () => {
		const pages = siteFetch();
		const from: CoopShop = {
			...madeUpShop(pages as typeof fetch),
			findStore: async () => {
				const store = await shop().findStore('12345');
				return { ...store, departments: store.departments.filter((d) => d.path !== FILE) };
			}
		};
		expect(await lookAtCoop(db, from, placing(1, 3), 'torskfilé', later(60))).toBe(true);
		expect(pages.asked).toEqual([`https://www.coop.se/handla${LOK}`]);
	});
});

it('needs a store first', async () => {
	await expect(chooseStep(db, shop(), claude(), WEEK, [onion], NOW)).rejects.toThrow('postnummer');
});

describe('the departments read', () => {
	it('keep the offers, also with what is chosen by hand', async () => {
		const offers = [
			{
				text: '2 för 42 kr',
				unit: 21,
				isMember: false,
				isStanding: true,
				from: '2026-10-04T22:00:00Z',
				to: 'x'
			}
		];
		const [product] = productsNamed('Formfranska');
		await saveCoopStore(db, '12345', await shop().findStore('12345'), NOW);
		await saveDepartment(db, BROD, [{ ...product, offers }], NOW);
		expect((await productsOf(db, [BROD])).get(BROD)![0].offers).toEqual(offers);
		expect((await findProducts(db, '', ['formfranska'], 5))[0].offers).toEqual(offers);
		await chooseByHand(db, WEEK, 'bröd', product.ean, NOW);
		const chosen = async () => (await choicesOf([bread])).get('bröd')!.product!.offers;
		expect(await chosen()).toEqual(offers);
		// A member price is only for a household that counts on them.
		const member = [{ ...offers[0], isMember: true }];
		await saveDepartment(db, BROD, [{ ...product, offers: [...offers, ...member] }], NOW);
		expect(await chosen()).toHaveLength(2);
		await saveSettings(db, { memberPrices: false });
		expect(await chosen()).toEqual(offers);
		expect((await findProducts(db, '', ['formfranska'], 5))[0].offers).toEqual(offers);
		// Read again, the choice has the offers of now.
		await saveDepartment(db, BROD, [product], NOW);
		expect(await chosen()).toEqual([]);
		// And none from a store before, which does not have the department.
		await saveDepartment(db, BROD, [{ ...product, offers }], NOW);
		const store = await shop().findStore('12345');
		await saveCoopStore(db, '54321', { ...store, id: '900002', departments: [] }, NOW);
		expect(await chosen()).toEqual([]);
	});

	it('are let go when the store is another, and kept when it is the same', async () => {
		const store = await shop().findStore('12345');
		await saveCoopStore(db, '12345', store, NOW);
		await saveDepartment(db, LOK, [], NOW);
		await shop().readDepartments(store, [LOK], (path, p) => saveDepartment(db, path, p, NOW));
		await saveCoopStore(db, '12346', store, NOW);
		expect((await productsOf(db, [LOK])).get(LOK)).toHaveLength(2);
		await saveCoopStore(db, '54321', { ...store, id: '900002' }, NOW);
		expect((await productsOf(db, [LOK])).size).toBe(0);
	});

	it('are searched by the words in any order, and also inside a word', async () => {
		await saveDepartment(
			db,
			LOK,
			productsNamed('Mellanmjölk Laktosfri', 'Laktosfri Mellanmjölkdryck', 'Mellanmjölk'),
			NOW
		);
		expect((await findProducts(db, '', ['laktosfri', 'mjölk'], 30)).map((p) => p.name)).toEqual([
			'Mellanmjölk Laktosfri',
			'Laktosfri Mellanmjölkdryck'
		]);
	});

	it('are searched by every word, and without words by where the item belongs', async () => {
		await saveCoopStore(db, '12345', await shop().findStore('12345'), NOW);
		await chooseAll([onion, bread], claude());
		const names = async (item: string, words: string[]) =>
			(await findProducts(db, item, words, 30)).map((p) => p.name);
		expect(await names('bröd', [])).toEqual(['Rågbröd skivat', 'Formfranska']);
		expect(await names('bröd', ['lök'])).toEqual(['Gul lök', 'Röd lök']);
		expect(await names('bröd', ['röd', 'lök'])).toEqual(['Röd lök']);
		expect(await names('bröd', ['100%'])).toEqual([]);
	});
});

describe("Claude's answer about products", () => {
	const shelf = {
		department: 'Bröd',
		products: productsNamed('Rågbröd', 'Formfranska')
	};
	const row = (extra: object) => ({ row: 1, product: 1, sure: true, reason: '', ...extra });

	it('tells one not found from one left out, and numbers that do not exist', async () => {
		const rows = [bread, bread, bread];
		const picks = await askProducts(
			[shelf],
			rows,
			answering({ rows: [row({}), row({ row: 2, product: 99 }), row({ row: 7 })] })
		);
		expect(picks.get(0)?.product.name).toBe('Rågbröd');
		expect(picks.get(1)).toBeNull();
		expect(picks.has(2)).toBe(false);
	});

	it('is unsure also without a reason, and by the rules of the app', async () => {
		const pick = async (answer: object) =>
			(await askProducts([shelf], [bread], answering({ rows: [row(answer)] }))).get(0)?.reason;
		expect(await pick({ sure: false })).toBe('Claude är osäker');
		expect(await pick({ product: 2 })).toBe('Heter något annat hos Coop');
	});

	it.each([
		['Mjölk', null, 'Mellanmjölk', ''],
		['Krossade tomater', '2 burkar', 'Tomater krossade', ''],
		['Kycklingfilé', '900 g', 'Kycklingbröstfilé', ''],
		['Timjan', '1 kruka', 'Timjan Torkad', 'Kanske inte i kruka'],
		['Timjan', '1 kruka', 'Timjan Kruka', ''],
		['Skumtomtar', null, 'Marshmallows', 'Heter något annat hos Coop'],
		// Nothing to compare.
		['Ål', null, 'Fisk', '']
	])('%s %s as %s', (text, amount, name, expected) => {
		expect(doubt({ text, amount }, { ...shelf.products[0], name })).toBe(expected);
	});
});
