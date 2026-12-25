// What is read from coop.se's shop: the store of a postcode, the departments and a department's
// products. The pages ask Coop for these themselves, in the browser (browser.ts); here is what is
// kept of the answers, and how it is checked. See docs/beslut/0032-varor-hos-coop.md.
import type { CoopOffer, CoopProduct } from '../../coop';
import { isObject, kronor, slug, tidy } from '../offers/common';

/** Coop could not be read, with a reason in Swedish to show. */
export class CoopError extends Error {}

/** A department at the end of a branch, such as { path: "/varor/ost/farskost", name: "Ost › Färskost" }. */
export interface Department {
	path: string;
	name: string;
}

/** The store that delivers to a postcode, and the cookies that make coop.se show it. */
export interface CoopStore {
	id: string;
	name: string;
	cookies: Cookie[];
	departments: Department[];
}

export interface Cookie {
	name: string;
	value: string;
}

/** coop.se showed another store than the cookies are for, as when their cart is gone. */
export class StoreLostError extends CoopError {
	/** The department that was asked for. */
	constructor(readonly path: string) {
		super('Coop visar en annan butik än er. Försök igen.');
	}
}

/** How coop.se is reached: a browser, or in the tests a made-up site. */
export interface CoopShop {
	/** The store that delivers to the postcode. Throws a CoopError when there is none. */
	findStore(postcode: string): Promise<CoopStore>;
	/**
	 * Reads the departments' pages as the store shows them, and hands over each when it is read, or
	 * null when it could not be. Throws a StoreLostError when the cookies no longer give the store.
	 */
	readDepartments(
		store: Pick<CoopStore, 'id' | 'cookies'>,
		paths: string[],
		onread: (path: string, products: CoopProduct[] | null) => Promise<void>
	): Promise<void>;
}

export const ORIGIN = 'https://www.coop.se';

/** The address of a department's page. */
export const departmentUrl = (path: string) => `${ORIGIN}/handla${path}`;

const isDepartmentPath = (path: string) => /^\/varor(?:\/[a-z0-9-]+)+$/.test(path);

export const NO_STORE = 'Coop levererar inte hem till det postnumret.';
export const NO_ANSWER = 'Coop svarade inte. Försök igen om en stund.';
export const BAD_FORMAT = 'Coop svarade i ett format appen inte känner igen.';

/**
 * A department's answer made small enough to send from the browser. Null when it is not Coop's.
 *
 * Runs in the browser from its source text, so it must use nothing outside itself and must not
 * define functions inside itself, which the bundler would name with a helper the page lacks.
 */
export function slimProducts(text: string): unknown {
	try {
		const products = [];
		for (const item of JSON.parse(text).results.items) {
			const offers = [];
			for (const offer of Array.isArray(item.onlinePromotions) ? item.onlinePromotions : []) {
				offers.push({
					type: offer?.type,
					price: offer?.priceData?.b2cPrice,
					count: offer?.numberOfProductRequired,
					member: offer?.medMeraRequired,
					from: offer?.startDate,
					to: offer?.endDate
				});
			}
			products.push({
				ean: item.ean,
				name: item.name,
				brand: item.manufacturerName,
				size: item.packageSizeInformation,
				unit: item.salesUnit,
				price: item.salesPriceData?.b2cPrice,
				image: item.imageUrl,
				offers
			});
		}
		return products;
	} catch {
		return null;
	}
}

/** A department in Coop's tree. */
interface CoopNode {
	name: string;
	children: CoopNode[];
}

/** The tree of departments as the names down to each of its ends. In the browser, like slimProducts(). */
export function slimDepartments(text: string): unknown {
	try {
		const ends: unknown[] = [];
		const nodes: { node: CoopNode; above: string[] }[] = [];
		for (const node of JSON.parse(text).nodes) nodes.push({ node, above: [] });
		while (nodes.length) {
			const { node, above } = nodes.shift()!;
			const names = [...above, node.name];
			if (!node.children.length) ends.push(names);
			for (const child of node.children) nodes.push({ node: child, above: names });
		}
		return ends;
	} catch {
		return null;
	}
}

/**
 * A department's products, the most bought ones when it has more than its page shows, as
 * slimProducts() leaves them. Null when they are in another form.
 */
export function parseProducts(slim: unknown): CoopProduct[] | null {
	if (!Array.isArray(slim)) return null;
	const products = slim.filter(isObject).flatMap((item): CoopProduct[] => {
		const { ean, price } = item;
		const name = tidy(item.name);
		if (typeof ean !== 'string' || !/^\d{8,14}$/.test(ean) || !name) return [];
		if (typeof price !== 'number' || !(price > 0)) return [];
		// Sold by weight, the price is for a kilo and the package only what one is thought to weigh.
		const weighed = item.unit === 'Vikt';
		return [
			{
				ean,
				name,
				brand: tidy(item.brand),
				size: weighed ? 'lösvikt' : sizeText(item.size),
				price: `${kronor(price)} kr${weighed ? '/kg' : ''}`,
				image: typeof item.image === 'string' ? item.image : null,
				offers: parseOffers(item.offers, price, weighed)
			}
		];
	});
	// Products there were, but none that could be read: Coop has changed its answer.
	return products.length || !slim.length ? products : null;
}

/** Campaigns, and the prices for several that Coop has for a year at a time. */
const CAMPAIGNS = ['FIXED_PRICE', 'MULTI_BUY_FIXED_PRICE'];
const STANDING = 'EDLP';

/** What a product is offered for, as slimProducts() leaves it. Those of an unknown kind are left out. */
function parseOffers(slim: unknown, usual: number, weighed: boolean): CoopOffer[] {
	if (!Array.isArray(slim)) return [];
	return slim.filter(isObject).flatMap(({ type, price, count, member, from, to }): CoopOffer[] => {
		const isStanding = type === STANDING;
		if (!isStanding && !CAMPAIGNS.includes(String(type))) return [];
		if (typeof price !== 'number' || !(price > 0)) return [];
		if (typeof from !== 'string' || typeof to !== 'string') return [];
		if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return [];
		const isSeveral = typeof count === 'number' && count > 1;
		// Said to be for several, but not for how many.
		if (type === 'MULTI_BUY_FIXED_PRICE' && !isSeveral) return [];
		// What several pieces cost says nothing beside a price for a kilo, so there it is taken as the
		// usual one: shown, but after a lower price for a kilo.
		const unit = !isSeveral ? price : weighed ? usual : price / count;
		if (unit >= usual && !(isSeveral && weighed)) return [];
		const isMember = member === true;
		const label = isMember ? 'Medlemspris ' : isSeveral ? '' : 'Erbjudande ';
		const text = isSeveral
			? `${count} för ${kronor(price)} kr`
			: `${kronor(price)} kr${weighed ? '/kg' : ''}`;
		return [{ text: label + text, unit, isMember, isStanding, from, to }];
	});
}

/** The departments as slimDepartments() leaves them. Throws when there are none. */
export function parseDepartments(slim: unknown): Department[] {
	const departments = new Map<string, Department>();
	for (const end of Array.isArray(slim) ? slim : []) {
		if (!Array.isArray(end)) continue;
		const names = end.map(tidy);
		// The tree has addresses of its own, but they lack letters such as é and ü, which the pages'
		// addresses have as e and u, so the address is made from the names.
		const path = `/varor/${names.map((name) => slug(name).replace(/^-|-$/g, '')).join('/')}`;
		if (isDepartmentPath(path)) departments.set(path, { path, name: names.join(' › ') });
	}
	if (!departments.size) throw new CoopError(BAD_FORMAT);
	return [...departments.values()];
}

/** "280 gram ungefärlig vikt" as "ca 280 g"; other sizes as Coop writes them. */
const sizeText = (size: unknown) =>
	tidy(size).replace(/^([\d.,]+) gram ungefärlig vikt$/, (_, grams) => `ca ${grams} g`);
