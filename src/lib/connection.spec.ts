import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const refreshAll = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('$app/navigation', () => ({ refreshAll }));

import { loadAgain } from './connection';

let events: EventTarget;
let form: object | null;
beforeEach(() => {
	vi.useFakeTimers();
	refreshAll.mockClear();
	form = null;
	vi.stubGlobal('document', { querySelector: () => form });
	events = new EventTarget();
	vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
	vi.stubGlobal('removeEventListener', events.removeEventListener.bind(events));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const fails = (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch'));

it('loads at once when the server answers, also with a redirect to the login', async () => {
	const fetch = vi.fn(async () => ({ type: 'opaqueredirect', ok: false, status: 0 }));
	vi.stubGlobal('fetch', fetch);
	await loadAgain();
	expect(fetch).toHaveBeenCalledWith(
		'/version.json',
		expect.objectContaining({ redirect: 'manual' })
	);
	expect(refreshAll).toHaveBeenCalledTimes(1);
});

it('waits for the phone to be online again', async () => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response()).mockImplementationOnce(fails));
	const loaded = loadAgain();
	await vi.advanceTimersByTimeAsync(1_000);
	expect(refreshAll).not.toHaveBeenCalled();
	events.dispatchEvent(new Event('online'));
	await loaded;
	expect(refreshAll).toHaveBeenCalledTimes(1);
});

it('asks again after a while, when the phone says nothing', async () => {
	const fetch = vi
		.fn(async () => new Response())
		.mockImplementationOnce(fails)
		.mockImplementationOnce(fails);
	vi.stubGlobal('fetch', fetch);
	const loaded = loadAgain();
	await vi.advanceTimersByTimeAsync(10_000);
	expect(refreshAll).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(10_000);
	await loaded;
	expect(fetch).toHaveBeenCalledTimes(3);
});

it('leaves a form that was opened meanwhile alone', async () => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response()).mockImplementationOnce(fails));
	const loaded = loadAgain();
	form = {};
	await vi.advanceTimersByTimeAsync(10_000);
	await loaded;
	expect(refreshAll).not.toHaveBeenCalled();
});
