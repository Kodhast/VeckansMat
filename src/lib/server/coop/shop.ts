// How the app reaches Coop's shop: a browser, or in the browser tests the made-up shop at
// OFFER_SITE_URL. See docs/beslut/0032-varor-hos-coop.md.
import { getText, isObject, OfferError, parseJson } from '../offers/common';
import { offerSites } from '../offers/index';
import { shopInBrowser } from './browser';
import {
	CoopError,
	departmentUrl,
	NO_STORE,
	ORIGIN,
	parseDepartments,
	parseProducts,
	slimDepartments,
	slimProducts,
	type CoopShop
} from './pages';

export const coopShop = (env: Cloudflare.Env): CoopShop =>
	env.OFFER_SITE_URL ? madeUpShop(offerSites(env).fetch) : shopInBrowser(env.BROWSER);

/**
 * Reads a made-up shop as shopInBrowser() reads the real one. It is no browser but JSON: under
 * /postnummer/<postcode> the store and the departments its pages would have been answered with,
 * and at a department's address its products.
 */
export const madeUpShop = (fetcher: typeof fetch): CoopShop => ({
	async findStore(postcode) {
		let page: unknown;
		try {
			page = parseJson('Coop', await getText(fetcher, 'Coop', `${ORIGIN}/postnummer/${postcode}`));
		} catch (e) {
			// A postcode the made-up shop does not know is refused, as the test sites refuse all else.
			throw new CoopError(
				e instanceof OfferError && /40[34]/.test(e.message) ? NO_STORE : String(e)
			);
		}
		if (!isObject(page)) throw new CoopError('Coop svarade i ett format appen inte känner igen.');
		return {
			id: String(page.code),
			name: String(page.name),
			cookies: [{ name: 'coop-cart', value: String(page.code) }],
			departments: parseDepartments(slimDepartments(JSON.stringify(page.tree)))
		};
	},
	async readDepartments(_store, paths, onread) {
		for (const path of paths) {
			const text = await getText(fetcher, 'Coop', departmentUrl(path)).catch(() => null);
			await onread(path, text === null ? null : parseProducts(slimProducts(text)));
		}
	}
});
