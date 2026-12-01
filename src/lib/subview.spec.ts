import { describe, expect, it, vi } from 'vitest';
import { goBack, noteArrival, transitionType } from './subview';

describe('transitionType', () => {
	it('slides forward from a main view to Inställningar or Om', () => {
		expect(transitionType('/', '/installningar')).toBe('kh-forward');
		expect(transitionType('/handla', '/om')).toBe('kh-forward');
	});

	it('slides back from Inställningar or Om to a main view', () => {
		expect(transitionType('/installningar', '/')).toBe('kh-back');
		expect(transitionType('/om', '/veckor')).toBe('kh-back');
	});

	it('leaves every other move without a slide', () => {
		expect(transitionType('/', '/handla')).toBeNull();
		expect(transitionType('/installningar', '/installningar/3')).toBeNull();
		expect(transitionType('/installningar/3', '/installningar')).toBeNull();
		expect(transitionType('/om', '/installningar')).toBeNull();
		expect(transitionType(undefined, '/om')).toBeNull();
	});
});

describe('goBack', () => {
	it('goes back in the history when the view before was in the app', () => {
		const back = vi.fn();
		const home = vi.fn();
		noteArrival({ url: new URL('http://localhost/') });
		goBack({ back }, home);
		expect(back).toHaveBeenCalledOnce();
		expect(home).not.toHaveBeenCalled();
	});

	it('goes home when the view was opened by itself', () => {
		const back = vi.fn();
		const home = vi.fn();
		noteArrival(null);
		goBack({ back }, home);
		expect(home).toHaveBeenCalledOnce();
		expect(back).not.toHaveBeenCalled();
	});
});
