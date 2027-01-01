// Opens coop.se's shop in Cloudflare's Browser Rendering, as a visitor's browser would, and reads
// what the pages ask Coop for. Tried by hand; the tests use the made-up shop in shop.ts.
// See docs/beslut/0032-varor-hos-coop.md.
import type { Browser, BrowserContext, Page, PuppeteerWorkers } from '@cloudflare/puppeteer';
import type { CoopProduct } from '../../coop';
import {
	BAD_FORMAT,
	CoopError,
	departmentUrl,
	NO_ANSWER,
	NO_STORE,
	parseDepartments,
	parseProducts,
	slimDepartments,
	slimProducts,
	StoreLostError,
	type Cookie,
	type CoopShop
} from './pages';

const TIMEOUT_MS = 15_000;
/** Asked on a timer, as a tab that lies behind another draws nothing to be asked at. */
const WAIT = { timeout: TIMEOUT_MS, polling: 100 };
/** How long a step waits for a browser, and how often it asks. A new one is given in 20 seconds. */
const WAIT_FOR_BROWSER_MS = 25_000;
const POLL_MS = 4_000;
const CONNECT_MS = 5_000;
const DAY_SPENT = 'Dagens läsning av Coop är slut. Försök igen i morgon.';
/** Two pages at a time, as a person with two tabs. */
const TABS = 2;
/** Any department's page can ask for the postcode; this one is small and always there. */
const START = '/varor/mejeri-agg/mjolk/mellanmjolk';
/** The cookies that tell coop.se which cart, and so which store, the visitor has. */
const SESSION = ['coop-cart', 'coop-storeContext'];

/**
 * Run in the page before its own scripts: keeps the answers to what the page asks Coop for. The
 * products are kept with the store and the department asked about, as the page first asks about
 * its usual store and, for a department that is gone, about another.
 */
const CAPTURE = `(() => {
	window.__coop = {};
	const { open, send } = XMLHttpRequest.prototype;
	XMLHttpRequest.prototype.open = function (method, url, ...rest) {
		this.__url = String(url);
		return open.call(this, method, url, ...rest);
	};
	XMLHttpRequest.prototype.send = function (body) {
		const url = this.__url ?? '';
		this.addEventListener('load', () => {
			const answer = { status: this.status, text: this.responseText };
			if (/\\/categories\\/tree\\/\\d+/.test(url)) window.__coop.tree = answer;
			if (/\\/coopstore\\?/.test(url)) window.__coop.store = answer;
			if (/\\/entities\\/by-attribute/.test(url) && this.status === 200) {
				let department = null;
				try { department = JSON.parse(body).requestAlias.details; } catch {}
				window.__coop.products = { ...answer, department, store: /[?&]store=(\\d+)/.exec(url)?.[1] };
			}
		});
		return send.call(this, body);
	};
})();`;

/** Clicks the first button with the text, whatever lies over it. */
const click = (page: Page, text: string) =>
	page.waitForFunction(
		`(() => {
			const button = [...document.querySelectorAll('button')].find((b) => b.innerText.includes(${JSON.stringify(text)}));
			button?.click();
			return !!button;
		})()`,
		WAIT
	);

async function newPage(visitor: BrowserContext): Promise<Page> {
	const page = await visitor.newPage();
	await page.evaluateOnNewDocument(CAPTURE);
	// Pictures and fonts are not needed, so they are neither fetched nor waited for.
	await page.setRequestInterception(true);
	page.on('request', (request) => {
		const skip = ['image', 'font', 'media'].includes(request.resourceType());
		// A request the page has let go of can be answered no more.
		(skip ? request.abort() : request.continue()).catch(() => {});
	});
	return page;
}

/** Whether another step or the offers have a page open in the browser. */
const isBusy = (browser: Browser) =>
	browser.targets().some((target) => target.type() === 'page' && target.url() !== 'about:blank');

/** The browser of a session, or an error when it does not answer soon. */
async function connect(puppeteer: PuppeteerWorkers, binding: BrowserRun, sessionId: string) {
	const connecting = puppeteer.connect(binding, sessionId);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			// One that answers after all is let go.
			connecting.then((browser) => browser.disconnect()).catch(() => {});
			reject(new Error('The browser did not answer in time'));
		}, CONNECT_MS);
	});
	try {
		return await Promise.race([connecting, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** A browser an earlier step left open, or null when none is to be had. */
async function openedBefore(
	puppeteer: PuppeteerWorkers,
	binding: BrowserRun
): Promise<Browser | null> {
	const sessions = await puppeteer.sessions(binding).catch(() => []);
	for (const { sessionId } of sessions) {
		// Every one is tried: Cloudflare can list one as connected although its step has let it go.
		try {
			const browser = await connect(puppeteer, binding, sessionId);
			if (!isBusy(browser)) return browser;
			await browser.disconnect();
		} catch (e) {
			console.warn('A browser left open could not be used', e);
		}
	}
	return null;
}

/**
 * A browser an earlier step left open, or a new one. The free plan starts one in 20 seconds at
 * most, and the steps follow each other sooner than that, so a refused start is waited out.
 */
async function openBrowser(binding: BrowserRun): Promise<Browser> {
	// Loaded only when Coop is read, so every other request skips it.
	const { default: puppeteer } = await import('@cloudflare/puppeteer');
	const started = Date.now();
	for (;;) {
		const before = await openedBefore(puppeteer, binding);
		const waited = Date.now() - started;
		if (before) {
			console.log(`Coop is read in the browser left open, after ${waited} ms`);
			return before;
		}
		try {
			const browser = await puppeteer.launch(binding);
			console.log(`Coop is read in a new browser, after ${waited} ms`);
			return browser;
		} catch (e) {
			// Cloudflare's words for the free day's ten minutes being spent.
			if (/time limit exceeded/i.test(String(e))) throw new CoopError(DAY_SPENT, { cause: e });
			if (Date.now() - started + POLL_MS > WAIT_FOR_BROWSER_MS)
				throw new CoopError('Coop går inte att läsa just nu. Försök igen om en stund.', {
					cause: e
				});
			console.warn('No new browser yet', e);
		}
		await new Promise((done) => setTimeout(done, POLL_MS));
	}
}

/**
 * Does the work as a visitor of its own, with no cookies from another. The browser is left open for
 * the next step, and never closed here, as another step may have come to it: Cloudflare closes it
 * when nobody has used it for a minute.
 */
async function visit<T>(
	binding: BrowserRun,
	work: (visitor: BrowserContext) => Promise<T>
): Promise<T> {
	const browser = await openBrowser(binding);
	let visitor: BrowserContext | undefined;
	try {
		visitor = await browser.createBrowserContext();
		return await work(visitor);
	} catch (e) {
		if (e instanceof CoopError) throw e;
		throw new CoopError(NO_ANSWER, { cause: e });
	} finally {
		// What fails to close must not hide what went wrong before.
		await visitor?.close().catch(() => {});
		await browser.disconnect().catch(() => {});
	}
}

/** The shop, read with the Worker's browser binding. */
export function shopInBrowser(binding: BrowserRun): CoopShop {
	return {
		findStore: (postcode) =>
			visit(binding, async (visitor) => {
				const page = await newPage(visitor);
				let answer: { status: number; text: string };
				try {
					await page.goto(departmentUrl(START), {
						waitUntil: 'domcontentloaded',
						timeout: TIMEOUT_MS
					});
					// Buying something is what makes Coop ask where the visitor is. The cart is this
					// visitor's own, which nobody else sees.
					await click(page, 'Lägg i varukorg');
					const field = await page.waitForSelector('[role=dialog] input', {
						timeout: TIMEOUT_MS
					});
					await field!.type(postcode);
					await field!.press('Enter');
					await page.waitForFunction('window.__coop.store', WAIT);
					answer = (await page.evaluate('window.__coop.store')) as typeof answer;
				} catch (e) {
					throw new CoopError(NO_ANSWER, { cause: e });
				}
				if (answer.status === 400 || answer.status === 404) throw new CoopError(NO_STORE);
				const store = JSON.parse(answer.text) as { code?: unknown; name?: unknown };
				if (typeof store.code !== 'string' || typeof store.name !== 'string')
					throw new CoopError(BAD_FORMAT);
				try {
					// The page shows the store's products once the cart is the store's.
					await page.waitForFunction(
						`window.__coop.tree && window.__coop.products?.store === ${JSON.stringify(store.code)}`,
						WAIT
					);
				} catch (e) {
					throw new CoopError('Coop visade inte butikens varor i tid.', { cause: e });
				}
				return {
					id: store.code,
					name: store.name,
					cookies: sessionOf(await page.cookies()),
					departments: parseDepartments(
						await page.evaluate(`(${slimDepartments})(window.__coop.tree.text)`)
					)
				};
			}),

		readDepartments: (store, paths, onread) =>
			visit(binding, async (visitor) => {
				const waiting = [...paths];
				const tab = async () => {
					const page = await newPage(visitor);
					await page.setCookie(
						...store.cookies.map((c) => ({ ...c, domain: '.coop.se', path: '/', secure: true }))
					);
					for (let path = waiting.shift(); path; path = waiting.shift()) {
						await onread(path, await readDepartment(page, path, store.id));
						// A browser that is gone says nothing about the departments left, which the next step
						// reads in another. The one it went at counts as tried, as it may be what closed it.
						if (page.isClosed() || !page.browser().connected) waiting.length = 0;
					}
				};
				// When one tab fails the other stops too, and both are done before the browser is let go:
				// a page that closes under a tab says nothing about its department.
				const tabs = Array.from({ length: Math.min(TABS, paths.length) }, () =>
					tab().catch((e) => {
						waiting.length = 0;
						throw e;
					})
				);
				const failed = (await Promise.allSettled(tabs)).find((t) => t.status === 'rejected');
				if (failed) throw failed.reason;
			})
	};
}

const sessionOf = (cookies: Cookie[]) =>
	cookies.filter((c) => SESSION.includes(c.name)).map(({ name, value }) => ({ name, value }));

/** The department's products in the store, or null when the page did not show them in time. */
async function readDepartment(
	page: Page,
	path: string,
	storeId: string
): Promise<CoopProduct[] | null> {
	try {
		await page.goto(departmentUrl(path), { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
		await page.waitForFunction(
			`window.__coop.products?.store === ${JSON.stringify(storeId)}`,
			WAIT
		);
		// The page of a department that is gone shows products of another.
		const department = await page.evaluate('window.__coop.products.department');
		if (`/varor${department}` !== path) return null;
		return parseProducts(await page.evaluate(`(${slimProducts})(window.__coop.products.text)`));
	} catch (e) {
		const shown = await page.evaluate('window.__coop?.products?.store').catch(() => undefined);
		if (shown !== undefined && shown !== storeId) throw new StoreLostError(path);
		console.error(`Coop's department ${path} could not be read`, e);
		return null;
	}
}
