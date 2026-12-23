import { describe, expect, it } from 'vitest';
import {
	groupOf,
	postcodeText,
	productText,
	productUrl,
	readPostcode,
	thumbnail,
	type CoopChoice
} from './coop';

const product = {
	ean: '2000000000042',
	name: 'Rågbröd skivat',
	brand: 'Exempel',
	size: '500 g',
	price: '24,90 kr',
	image: null
};
const choice = (extra: Partial<CoopChoice> = {}): CoopChoice => ({
	item: 'bröd',
	product,
	reason: '',
	byHand: false,
	isNew: true,
	isOld: false,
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
