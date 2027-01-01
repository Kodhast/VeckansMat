import { describe, expect, it } from 'vitest';
import {
	currentOffer,
	groupOf,
	postcodeText,
	productText,
	productUrl,
	readPostcode,
	thumbnail,
	type CoopChoice,
	type CoopOffer
} from './coop';

const product = {
	ean: '2000000000042',
	name: 'Rågbröd skivat',
	brand: 'Exempel',
	size: '500 g',
	price: '24,90 kr',
	image: null,
	offers: []
};
const choice = (extra: Partial<CoopChoice> = {}): CoopChoice => ({
	item: 'bröd',
	product,
	reason: '',
	byHand: false,
	isNew: true,
	isOld: false,
	isUnseen: false,
	...extra
});

describe('the headings of Varor hos Coop', () => {
	it('puts what needs a look first, and tells new from remembered', () => {
		expect(groupOf(undefined)).toBe('waiting');
		expect(groupOf(choice({ reason: 'Ni skrev bara bröd' }))).toBe('check');
		expect(groupOf(choice({ product: null }))).toBe('none');
		expect(groupOf(choice())).toBe('new');
		expect(groupOf(choice({ isNew: false }))).toBe('same');
	});
});

describe('the offer shown', () => {
	const offer = (text: string, unit: number, extra: Partial<CoopOffer> = {}): CoopOffer => ({
		text,
		unit,
		isMember: false,
		isStanding: false,
		from: '2026-12-20T23:00:00Z',
		to: '2026-12-27T23:00:00Z',
		...extra
	});
	const at = (time: string, ...offers: CoopOffer[]) => currentOffer(offers, new Date(time))?.text;

	it('is the lowest campaign, before a price that always holds', () => {
		const standing = offer('2 för 28 kr', 14, { isStanding: true });
		const day = '2026-12-25T12:00:00Z';
		expect(at(day, standing, offer('20 kr', 20), offer('15 kr', 15))).toBe('15 kr');
		expect(at(day, standing)).toBe('2 för 28 kr');
		expect(at(day)).toBeUndefined();
	});

	it('begins and ends at midnight in Sweden', () => {
		expect(at('2026-12-20T22:59:59Z', offer('20 kr', 20))).toBeUndefined();
		expect(at('2026-12-20T23:00:00Z', offer('20 kr', 20))).toBe('20 kr');
		expect(at('2026-12-27T22:59:59Z', offer('20 kr', 20))).toBe('20 kr');
		expect(at('2026-12-27T23:00:00Z', offer('20 kr', 20))).toBeUndefined();
	});
});

describe('a product', () => {
	it('has its page by its number, and its package after its name', () => {
		expect(productUrl('2000000000042')).toBe('https://www.coop.se/handla/varor/x-2000000000042');
		expect(productText(product)).toBe('Rågbröd skivat 500 g');
		expect(productText({ ...product, size: '' })).toBe('Rågbröd skivat');
	});

	it('has a small picture from Coop only', () => {
		expect(
			thumbnail('http://res.cloudinary.com/coopsverige/image/upload/v1/cloud/700440.tiff')
		).toBe(
			'https://res.cloudinary.com/coopsverige/image/upload/w_144,h_144,c_pad,b_white,f_auto,q_auto/v1/cloud/700440.tiff'
		);
		expect(thumbnail('https://annan.example/bild.png')).toBeNull();
		expect(thumbnail(null)).toBeNull();
	});
});

describe('a postcode', () => {
	it('is five digits, however it is spaced', () => {
		expect(readPostcode(' 123 45 ')).toBe('12345');
		expect(postcodeText('12345')).toBe('123 45');
	});

	it.each(['', '1234', '123456', '01234', 'SE-12345'])('is not "%s"', (text) => {
		expect(readPostcode(text)).toBeNull();
	});
});
