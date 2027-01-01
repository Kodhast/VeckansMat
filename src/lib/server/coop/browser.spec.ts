import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shopInBrowser } from './browser';
import { CoopError, StoreLostError } from './pages';

// Only how the browser is taken, shared between tabs and let go. What coop.se answers is tried by
// hand.
const { puppeteer, browser, context } = vi.hoisted(() => {
	const context = { newPage: vi.fn(), close: vi.fn(async () => {}) };
	const browser = {
		connected: true,
		targets: vi.fn((): { type: () => string; url: () => string }[] => []),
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
const read = (onread = vi.fn(async () => {})) =>
	shopInBrowser({} as BrowserRun).readDepartments(store, PATHS, onread);

/** A tab whose pages show a store after a while, or fail once the visitor's tabs are closed. */
function tab(shown: string, ms: number) {
	const isClosed = () => context.close.mock.calls.length > 0;
	return {
		evaluateOnNewDocument: async () => {},
		setRequestInterception: async () => {},
		on: () => {},
		isClosed,
		browser: () => browser,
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
	browser.connected = true;
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.spyOn(console, 'log').mockImplementation(() => {});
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

it('says nothing about the departments left when the browser is gone', async () => {
	const onread = vi.fn(async () => {
		browser.connected = false;
	});
	await read(onread);
	// At most the one each tab was at.
	expect(onread.mock.calls.length).toBeLessThanOrEqual(2);
	expect(onread).not.toHaveBeenCalledWith(PATHS[2], null);
	expect(onread).not.toHaveBeenCalledWith(PATHS[3], null);
});

it('goes on in the browser of the step before, and leaves it open', async () => {
	// Cloudflare can list it as connected although the step before has let it go.
	puppeteer.sessions.mockResolvedValue([{ sessionId: 'free', connectionId: 'x' }]);
	await read();
	expect(puppeteer.connect).toHaveBeenCalledWith({}, 'free');
	expect(puppeteer.launch).not.toHaveBeenCalled();
	expect(context.close).toHaveBeenCalledOnce();
	expect(browser.disconnect).toHaveBeenCalledOnce();
	expect(browser.close).not.toHaveBeenCalled();
});

/** A page open in the browser. */
const page = (url: string) => ({ type: () => 'page', url: () => url });

it('leaves a browser that others read in to them', async () => {
	puppeteer.sessions.mockResolvedValue([{ sessionId: 'theirs' }, { sessionId: 'free' }]);
	const theirs = { targets: () => [page('https://www.coop.se/')], disconnect: vi.fn() };
	puppeteer.connect.mockResolvedValueOnce(theirs);
	await read();
	expect(theirs.disconnect).toHaveBeenCalledOnce();
	expect(puppeteer.connect).toHaveBeenLastCalledWith({}, 'free');
});

it('goes past a browser that does not answer', async () => {
	vi.useFakeTimers();
	puppeteer.sessions.mockResolvedValue([{ sessionId: 'slow' }]);
	const slow = { disconnect: vi.fn(async () => {}) };
	puppeteer.connect.mockReturnValueOnce(
		new Promise((done) => setTimeout(() => done(slow), 60_000))
	);
	const reading = read();
	await vi.advanceTimersByTimeAsync(6_000);
	await reading;
	expect(puppeteer.launch).toHaveBeenCalledOnce();
	await vi.advanceTimersByTimeAsync(60_000);
	expect(slow.disconnect).toHaveBeenCalledOnce();
	vi.useRealTimers();
});

describe('when no new browser is given at once', () => {
	const refused = new Error('code: 429: message: Rate limit exceeded');
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	it('waits for one', async () => {
		puppeteer.launch.mockRejectedValueOnce(refused).mockRejectedValueOnce(refused);
		const onread = vi.fn(async () => {});
		const reading = read(onread);
		await vi.advanceTimersByTimeAsync(10_000);
		await reading;
		expect(puppeteer.launch).toHaveBeenCalledTimes(3);
		expect(onread).toHaveBeenCalledTimes(PATHS.length);
	});

	it('gives up in the end, and says so', async () => {
		puppeteer.launch.mockRejectedValue(refused);
		const reading = expect(read()).rejects.toThrow('Coop går inte att läsa just nu');
		await vi.advanceTimersByTimeAsync(30_000);
		await reading;
	});
});

it('does not wait when the free day is spent', async () => {
	puppeteer.launch.mockRejectedValue(new Error('Browser time limit exceeded for today'));
	await expect(read()).rejects.toThrow('Försök igen i morgon');
	expect(puppeteer.launch).toHaveBeenCalledOnce();
});

it('starts a new browser when the one before is gone', async () => {
	puppeteer.sessions.mockResolvedValue([{ sessionId: 'free' }]);
	puppeteer.connect.mockRejectedValue(new Error('gone'));
	await read();
	expect(puppeteer.launch).toHaveBeenCalledOnce();
});

it('says so in words when a tab cannot be opened', async () => {
	context.newPage.mockRejectedValue(new Error('crash'));
	await expect(read()).rejects.toThrow(CoopError);
});
