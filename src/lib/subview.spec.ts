import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goBack, leaveForm, noteArrival, transitionType } from './subview';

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
	const back = vi.fn();
	const home = vi.fn();
	/** Where the back button leads after these navigations, from a view opened by itself. */
	const leads = () => {
		vi.clearAllMocks();
		goBack({ back }, home);
		expect(back.mock.calls.length + home.mock.calls.length).toBe(1);
		return back.mock.calls.length ? 'back' : 'home';
	};

	beforeEach(() => {
		// Ends what an earlier test left half done.
		noteArrival({ type: 'enter' });
		vi.clearAllMocks();
	});

	it('goes back in the history when the view before was in the app', () => {
		noteArrival({ type: 'link' });
		expect(leads()).toBe('back');
	});

	it('goes home when the view was opened by itself', () => {
		expect(leads()).toBe('home');
	});

	it('goes home when home took the place of a view opened by itself', () => {
		expect(leads()).toBe('home');
		noteArrival({ type: 'goto' });
		expect(leads()).toBe('home');
	});

	it('goes home when back at the view that was opened first', () => {
		noteArrival({ type: 'link' });
		noteArrival({ type: 'popstate', delta: -1 });
		expect(leads()).toBe('home');
	});

	it('goes back again after forward in the history', () => {
		noteArrival({ type: 'link' });
		noteArrival({ type: 'popstate', delta: -1 });
		noteArrival({ type: 'popstate', delta: 1 });
		expect(leads()).toBe('back');
	});

	it('leaves a form once for two quick taps, and again the next time', () => {
		noteArrival({ type: 'link' });
		noteArrival({ type: 'link' });
		leaveForm({ back }, home);
		leaveForm({ back }, home);
		expect(back).toHaveBeenCalledOnce();
		noteArrival({ type: 'popstate', delta: -1 });
		leaveForm({ back }, home);
		expect(back).toHaveBeenCalledTimes(2);
	});
});
