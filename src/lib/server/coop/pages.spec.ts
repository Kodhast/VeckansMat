import { currentOffer } from '../../coop';
import { describe, expect, it } from 'vitest';
import {
	coopDelivery,
	coopPromotion,
	coopShelves,
	siteFetch
} from '../../../../test/offer-sites.mjs';
import {
	CoopError,
	NO_STORE,
	parseDepartments,
	parseProducts,
	slimDepartments,
	slimProducts
} from './pages';
import { madeUpShop } from './shop';

const products = (items: unknown[]) =>
	parseProducts(slimProducts(JSON.stringify({ results: { items } })));

describe("a department's products", () => {
	it('have a price for a package, or for a kilo when they are sold by weight', () => {
		const [loose, single] = products(coopShelves['/varor/frukt-gronsaker/lok'])!;
		expect(loose).toMatchObject({ name: 'Gul lök', size: 'lösvikt', price: '14,95 kr/kg' });
		expect(single).toMatchObject({ name: 'Röd lök', size: 'ca 100 g', price: '4,50 kr' });
	});

	it('leaves out one without a number, a name or a price', () => {
		const [whole] = coopShelves['/varor/brod/matbrod'];
		const broken = [
			{ ...whole, ean: '' },
			{ ...whole, name: null },
			{ ...whole, salesPriceData: {} }
		];
		expect(products([whole, ...broken])).toHaveLength(1);
	});

	it('have what they are offered for, by the kinds the app knows', () => {
		const [loose] = coopShelves['/varor/frukt-gronsaker/lok'];
		const [whole] = coopShelves['/varor/brod/matbrod'];
		const texts = (product: object, ...onlinePromotions: unknown[]) =>
			products([{ ...product, onlinePromotions }])![0].offers.map((o) => o.text);
		const member = { medMeraRequired: true };
		const two = { numberOfProductRequired: 2 };
		expect(
			texts(
				whole,
				coopPromotion('FIXED_PRICE', 19.9),
				coopPromotion('FIXED_PRICE', 15, member),
				coopPromotion('MULTI_BUY_FIXED_PRICE', 40, two),
				coopPromotion('MULTI_BUY_FIXED_PRICE', 38, { ...two, ...member }),
				coopPromotion('EDLP', 45, two)
			)
		).toEqual([
			'Erbjudande 19,90 kr',
			'Medlemspris 15 kr',
			'2 för 40 kr',
			'Medlemspris 2 för 38 kr',
			'2 för 45 kr'
		]);
		// Pieces and kilos are not compared, so the lower price for a kilo goes first.
		const [byWeight] = products([
			{
				...loose,
				onlinePromotions: [
					coopPromotion('MULTI_BUY_FIXED_PRICE', 5, two),
					coopPromotion('FIXED_PRICE', 10)
				]
			}
		])!;
		expect(byWeight.offers.map((o) => o.text)).toEqual(['2 för 5 kr', 'Erbjudande 10 kr/kg']);
		expect(currentOffer(byWeight.offers)?.text).toBe('Erbjudande 10 kr/kg');
		// An unknown kind, no price, none that is lower, for an unknown number, and no days.
		expect(
			texts(
				whole,
				null,
				coopPromotion('PERCENT', 10),
				coopPromotion('FIXED_PRICE', null),
				coopPromotion('FIXED_PRICE', 24.9),
				coopPromotion('MULTI_BUY_FIXED_PRICE', 40),
				coopPromotion('MULTI_BUY_FIXED_PRICE', 49.8, two),
				coopPromotion('FIXED_PRICE', 10, { endDate: 'snart' })
			)
		).toEqual([]);
		expect(products([{ ...whole, onlinePromotions: 'nytt' }])![0].offers).toEqual([]);
	});

	it('is an empty department, or an answer in another form', () => {
		expect(products([])).toEqual([]);
		expect(products([{ kod: 1 }])).toBeNull();
		expect(parseProducts(slimProducts('<html>'))).toBeNull();
		expect(parseProducts(slimProducts('{}'))).toBeNull();
	});
});

describe('the departments', () => {
	it('are the ends of the tree, with addresses made from their names', () => {
		expect(parseDepartments(slimDepartments(JSON.stringify(coopDelivery.tree)))).toEqual([
			{ path: '/varor/frukt-gronsaker/lok', name: 'Frukt & grönsaker › Lök' },
			{ path: '/varor/brod/matbrod', name: 'Bröd › Matbröd' },
			// Coop's own address for it lacks the é.
			{ path: '/varor/fisk/file', name: 'Fisk › Filé' }
		]);
	});

	it('are none in an answer of another form', () => {
		expect(() => parseDepartments(slimDepartments('{"nodes":[]}'))).toThrow(CoopError);
		expect(() => parseDepartments(slimDepartments('<html>'))).toThrow(CoopError);
	});
});

describe('the store', () => {
	it('is the one that delivers to the postcode', async () => {
		const shop = madeUpShop(siteFetch() as typeof fetch);
		expect(await shop.findStore('12345')).toMatchObject({
			id: '900001',
			name: 'Stora Coop Exempelby'
		});
		await expect(shop.findStore('99999')).rejects.toThrow(NO_STORE);
	});
});
