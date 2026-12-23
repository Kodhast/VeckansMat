import { describe, expect, it } from 'vitest';
import { coopDelivery, coopShelves, siteFetch } from '../../../../test/offer-sites.mjs';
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
