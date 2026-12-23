// Coop: a store's page on coop.se loads its offers in the browser, so the page is opened in
// Cloudflare's Browser Rendering (coop-browser.ts) and the answer the page itself gets is read.
// The stores are listed in coop.se's sitemap. See docs/beslut/0023-erbjudanden.md.
import type { StoreChoice } from '../../offers';
import {
	formatError,
	getText,
	isObject,
	kronor,
	OfferError,
	perUnit,
	slug,
	tidy,
	titled,
	type Offer
} from './common';

export const LABEL = 'Coop';
const ORIGIN = 'https://www.coop.se';
const MAX_STORES = 30;

/** What a store's page gave in the browser: its heading and its offers, made smaller. */
export interface CoopPage {
	name: string | null;
	offers: unknown;
}

/** Opens the page at the address and reads it. */
export type OpenPage = (url: string) => Promise<CoopPage>;

/** A store's page name, such as "stora-coop/stora-coop-exempelby": its kind and its own name. */
const isStoreId = (id: string) => /^[a-z0-9-]+\/[a-z0-9-]+$/.test(id);

/** The address of the store's page. */
export const storePage = (storeId: string) => `${ORIGIN}/butiker-erbjudanden/${storeId}/`;

/** Coop's stores whose name matches the text. */
export async function searchStores(query: string, fetcher: typeof fetch): Promise<StoreChoice[]> {
	// The list of every page changes seldom, so Cloudflare may keep it for a day.
	const sitemap = await getText(fetcher, LABEL, `${ORIGIN}/sitemap_pages.xml`, {
		cf: { cacheTtl: 86_400, cacheEverything: true }
	});
	const stores = [
		...sitemap.matchAll(
			/<loc>https:\/\/www\.coop\.se\/butiker-erbjudanden\/([a-z0-9-]+\/([a-z0-9-]+))\/<\/loc>/g
		)
	];
	if (stores.length === 0) throw formatError(LABEL);
	// Store pages are named without å, ä and ö, so the search is too.
	const words = slug(query).split('-').filter(Boolean);
	return stores
		.filter(([, , name]) => words.every((word) => name.includes(word)))
		.slice(0, MAX_STORES)
		.map(([, id, name]) => ({ id, name: titled(name), place: '' }));
}

/** The store's offers this week, and the store's name as its page writes it. */
export async function fetchOffers(
	storeId: string,
	open: OpenPage
): Promise<{ offers: Offer[]; storeName: string | null }> {
	if (!isStoreId(storeId)) throw formatError(LABEL);
	const page = await open(storePage(storeId));
	return { offers: parseOffers(page.offers), storeName: tidy(page.name) || null };
}

/**
 * Coop's answer made small enough to send from the browser: each offer once, without the products
 * it covers, and with the first department it is sorted under. Null when it is not Coop's answer.
 *
 * Runs in the browser from its source text, so it must use nothing outside itself and must not
 * define functions inside itself, which the bundler would name with a helper the page lacks.
 */
export function slimAnswer(text: string): unknown {
	try {
		const offers = new Map<unknown, Record<string, unknown>>();
		for (const category of JSON.parse(text).categories) {
			for (const offer of category.offers) {
				const kept = offers.get(offer.offerId) ?? offer;
				delete kept.articles;
				if (category.name !== 'Alla') kept.category ??= category.name;
				offers.set(offer.offerId, kept);
			}
		}
		return [...offers.values()];
	} catch {
		return null;
	}
}

/** The offers as slimAnswer() leaves them. Throws when they are not shaped as expected. */
export function parseOffers(list: unknown): Offer[] {
	if (!Array.isArray(list)) throw formatError(LABEL);
	const offers = list.filter(isObject).flatMap((offer): Offer[] => {
		const name = tidy(offer.offerHeading);
		const price = isObject(offer.priceTerm) ? priceText(offer.priceTerm) : '';
		const validTo = day(offer.validityEnd);
		// One with a rule, such as other goods for 500 kr first, would look cheaper than it is.
		if (!name || !price || !validTo || tidy(offer.offerRulesText)) return [];
		return [
			{
				name,
				// A product without a brand, such as loose sweets, may have a "." for it.
				brand: /[\p{L}\d]/u.test(tidy(offer.brand)) ? tidy(offer.brand) : '',
				size: withoutStop(offer.contentAndTypeEnriched),
				price,
				// "Jfr-pris 90kr/kg." or "Jmfrpris: 31,25/kg".
				comparePrice: perUnit(
					withoutStop(offer.dealComparisionPriceEnriched).replace(/^[\p{L}-]+:?\s*(?=\d)/u, '')
				),
				category: tidy(offer.category),
				// The role of the offers the page marks as members' prices.
				member: Array.isArray(offer.dealRole) && offer.dealRole.includes('MF'),
				validFrom: day(offer.validityStart),
				validTo
			}
		];
	});
	if (offers.length === 0) {
		throw list.length === 0
			? new OfferError('Coop visade inga erbjudanden för butiken.')
			: formatError(LABEL);
	}
	return offers;
}

// Other units, such as "k02", are Coop's own, and its page shows the price alone.
const WEIGHED = ['kg', 'hg', 'l', 'liter'];

/**
 * The price as Coop shows it: "139 kr/kg", "3 för 20 kr" or "25 % rabatt". Empty when it is
 * written some other way, so that no wrong price is shown.
 */
function priceText(term: Record<string, unknown>): string {
	const { termStyle, percentageOff, offerPrice } = term;
	const quantity = typeof term.quantityOfMeasure === 'number' ? term.quantityOfMeasure : 1;
	if (termStyle === 'percentageOff' && typeof percentageOff === 'number' && quantity === 1)
		return `${kronor(percentageOff)} % rabatt`;
	// "regularPrice" is an offer that Coop does not call a lower price.
	const priced = termStyle === 'discountPrice' || termStyle === 'regularPrice';
	if (!priced || typeof offerPrice !== 'number') return '';
	const price = `${kronor(offerPrice)} kr`;
	if (quantity > 1) return `${quantity} för ${price}`;
	const unit = tidy(term.unitOfMeasure);
	return WEIGHED.includes(unit) ? `${price}/${unit}` : price;
}

/** "2026-10-26T00:00:00" as "2026-10-26". */
const day = (text: unknown) => /^\d{4}-\d{2}-\d{2}/.exec(tidy(text))?.[0] ?? null;

/** Coop ends its sizes with a full stop: "500 g.". */
const withoutStop = (text: unknown) => tidy(text).replace(/\.$/, '');
