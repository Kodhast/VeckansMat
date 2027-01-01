// The products at Coop chosen for the shopping list's items: what the view Varor hos Coop shows,
// and how it groups them (#266). See docs/beslut/0032-varor-hos-coop.md.
import { nameKey } from './names';

/** What Coop offers a product for beside its price. */
export interface CoopOffer {
	/** "Erbjudande 25 kr", "Medlemspris 20 kr/kg", "2 för 99 kr". */
	text: string;
	/** What one costs with it, or a kilo, to tell the better of two. */
	unit: number;
	isMember: boolean;
	/** A price for several that holds for a year, rather than a campaign. */
	isStanding: boolean;
	/** From when, and until but not including when. */
	from: string;
	to: string;
}

/** A product as its department's page shows it. */
export interface CoopProduct {
	/** The product number, which finds it at Coop. */
	ean: string;
	name: string;
	brand: string;
	/** The package, such as "500 g", or "lösvikt". */
	size: string;
	/** Without offers, for a package or a kilo: "24,90 kr", "14,95 kr/kg". */
	price: string;
	image: string | null;
	/** Also ones that are over or have not begun; `currentOffer` gives the one to show. */
	offers: CoopOffer[];
}

/** Where Coop delivers, and from which store. */
export interface CoopDelivery {
	postcode: string;
	storeName: string;
}

/** What was chosen for an item. */
export interface CoopChoice {
	/** The item's text as `itemKey` writes it. */
	item: string;
	/** Null when Coop has nothing for the item, or the household wants no product for it. */
	product: CoopProduct | null;
	/** Why the household should look at it, or empty. */
	reason: string;
	/** Chosen by the household rather than Claude. */
	byHand: boolean;
	/** Chosen for the week shown, rather than remembered from an earlier list. */
	isNew: boolean;
	/** The price is from a week before, or from the store before. */
	isOld: boolean;
	/** Coop's page no longer shows the product, so its price is as last seen and cannot be read again. */
	isUnseen: boolean;
}

/** What an item's choice is known by. */
export const itemKey = nameKey;

/** The choices by item. */
export const byItem = (choices: CoopChoice[]) => new Map(choices.map((c) => [c.item, c]));

/** The offer to show: a campaign before one that always holds, and otherwise the lowest price. */
export const currentOffer = (offers: CoopOffer[], now = new Date()): CoopOffer | undefined =>
	offers
		.filter(({ from, to }) => Date.parse(from) <= now.getTime() && now.getTime() < Date.parse(to))
		.toSorted((a, b) => Number(a.isStanding) - Number(b.isStanding) || a.unit - b.unit)[0];

/** The product's page at Coop. Only the number counts; Coop wants some text before it. */
export const productUrl = (ean: string) => `https://www.coop.se/handla/varor/x-${ean}`;

const IMAGES = 'https://res.cloudinary.com/coopsverige/image/upload/';

/** The product's picture, small, from Coop's image server; null for an address of another kind. */
export function thumbnail(image: string | null): string | null {
	const url = image?.replace(/^http:/, 'https:');
	return url?.startsWith(IMAGES)
		? `${IMAGES}w_144,h_144,c_pad,b_white,f_auto,q_auto/${url.slice(IMAGES.length)}`
		: null;
}

/** The product with its package, on one line: "Rågbröd skivat 500 g". */
export const productText = ({ name, size }: CoopProduct) => [name, size].filter(Boolean).join(' ');

/** The headings of the view, in order: what needs the household's eyes comes first. */
export const GROUPS = [
	{ key: 'check', title: 'Titta extra på' },
	{ key: 'none', title: 'Hittades inte' },
	{ key: 'waiting', title: 'Inte valda än' },
	{ key: 'same', title: 'Samma som förut' },
	{ key: 'new', title: 'Nya säkra val' }
] as const;

type Group = (typeof GROUPS)[number]['key'];

/** The heading an item stands under, by its choice; none is one not made yet. */
export function groupOf(choice: CoopChoice | undefined): Group {
	if (!choice) return 'waiting';
	if (choice.reason) return 'check';
	if (!choice.product) return 'none';
	return choice.isNew ? 'new' : 'same';
}

/** How the choosing goes, a step at a time: the view asks for the next one until it is done. */
export interface ChooseStep {
	step: 'departments' | 'read' | 'pick' | 'done';
	/** Departments still to read. */
	left: number;
}

/** A postcode as five digits, or null for anything else. */
export function readPostcode(text: string): string | null {
	const digits = text.replace(/\s/g, '');
	return /^[1-9]\d{4}$/.test(digits) ? digits : null;
}

/** "12345" as "123 45". */
export const postcodeText = (postcode: string) => `${postcode.slice(0, 3)} ${postcode.slice(3)}`;
