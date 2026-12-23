import { beforeEach, expect, it, vi } from 'vitest';
import { shopInBrowser } from './browser';
import { CoopError, StoreLostError } from './pages';

// Only how the browser is taken, shared between tabs and let go. What coop.se answers is tried by
// hand.
const { puppeteer, browser, context } = vi.hoisted(() => {
	const context = { newPage: vi.fn(), close: vi.fn(async () => {}) };
	const browser = {
		createBrowserContext: vi.fn(async () => context),
		disconnect: vi.fn(async () => {}),
		close: vi.fn(async () => {})
	};
	const puppeteer = { sessions: vi.fn(), connect: vi.fn(), launch: vi.fn() };
	return { puppeteer, browser, context };
});
vi.mock('@cloudflare/puppeteer', () => ({ default: puppeteer }));

const PATHS = ['a', 'b', 'c', 'd'].map((name) => `/varor/${name}`);
const store = { id: '1', cookies: [] };
const read = (onread = vi.fn(async () => {}), more = false) =>
	shopInBrowser({} as BrowserRun).readDepartments(store, PATHS, onread, more);

/** A tab whose pages show a store after a while, or fail once the visitor's tabs are closed. */
function tab(shown: string, ms: number) {
	const isClosed = () => context.close.mock.calls.length > 0;
	return {
		evaluateOnNewDocument: async () => {},
		setRequestInterception: async () => {},
		on: () => {},
		setCookie: async () => {},
		goto: async () => {
			await new Promise((done) => setTimeout(done, ms));
			if (isClosed()) throw new Error('Target closed');
		},
		waitForFunction: async () => {
			if (shown !== store.id) throw new Error('Timeout');
		},
		evaluate: async () => {
			if (isClosed()) throw new Error('Target closed');
			return shown;
		}
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(console, 'error').mockImplementation(() => {});
	puppeteer.sessions.mockResolvedValue([]);
	puppeteer.connect.mockResolvedValue(browser);
	puppeteer.launch.mockResolvedValue(browser);
	context.newPage.mockImplementation(async () => tab(store.id, 1));
});

it('says nothing about the departments left when the store is lost in one tab', async () => {
	context.newPage.mockResolvedValueOnce(tab('2', 1)).mockResolvedValueOnce(tab(store.id, 20));
	const onread = vi.fn(async () => {});
	await expect(read(onread)).rejects.toThrow(StoreLostError);
	// The other tab was let finish the page it was on, and took no more.
	expect(onread.mock.calls.map(([path]: unknown[]) => path)).toEqual([PATHS[1]]);
	await new Promise((done) => setTimeout(done, 40));
	expect(onread).toHaveBeenCalledOnce();
	// The store is looked for next, in the same browser.
	expect(browser.disconnect).toHaveBeenCalledOnce();
	expect(browser.close).not.toHaveBeenCalled();
});

it('goes on in the browser of the step before, and keeps it for the next', async () => {
	puppeteer.sessions.mockResolvedValue([
		{ sessionId: 'taken', connectionId: 'x' },
		{ sessionId: 'free' }
	]);
	await read(undefined, true);
	expect(puppeteer.connect).toHaveBeenCalledWith({}, 'free');
	expect(puppeteer.launch).not.toHaveBeenCalled();
	expect(context.close).toHaveBeenCalledOnce();
	expect(browser.disconnect).toHaveBeenCalledOnce();
	expect(browser.close).not.toHaveBeenCalled();
});

it('starts a new browser when the one before is gone', async () => {
	puppeteer.sessions.mockResolvedValue([{ sessionId: 'free' }]);
	puppeteer.connect.mockRejectedValue(new Error('gone'));
	await read();
	expect(puppeteer.launch).toHaveBeenCalledOnce();
});

it.each([
	['no browser is to be had', () => puppeteer.launch.mockRejectedValue(new Error('429'))],
	['a tab cannot be opened', () => context.newPage.mockRejectedValue(new Error('crash'))]
])('says so in words when %s', async (_, break_) => {
	break_();
	await expect(read()).rejects.toThrow(CoopError);
});
