// Opens coop.se's shop in Cloudflare's Browser Rendering, as a visitor's browser would, and reads
// what the pages ask Coop for. Tried by hand; the tests use the made-up shop in shop.ts.
// See docs/beslut/0032-varor-hos-coop.md.
import type { Browser, Page } from '@cloudflare/puppeteer';
import type { CoopProduct } from '../../coop';
import {
	CoopError,
	departmentUrl,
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

async function newPage(browser: Browser): Promise<Page> {
	const page = await browser.newPage();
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

async function withBrowser<T>(binding: BrowserRun, work: (browser: Browser) => Promise<T>) {
	// Loaded only when Coop is read, so every other request skips it.
	const { default: puppeteer } = await import('@cloudflare/puppeteer');
	let browser: Browser;
	try {
		browser = await puppeteer.launch(binding);
	} catch (e) {
		// The free day's browser time is spent, or too many are open.
		throw new CoopError('Coop går inte att läsa just nu. Försök igen om en stund.', { cause: e });
	}
	try {
		return await work(browser);
	} finally {
		// A browser that fails to close must not hide what went wrong before.
		await browser.close().catch(() => {});
	}
}

/** The shop, read with the Worker's browser binding. */
export function shopInBrowser(binding: BrowserRun): CoopShop {
	return {
		findStore: (postcode) =>
			withBrowser(binding, async (browser) => {
				const page = await newPage(browser);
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
					throw new CoopError('Coop svarade inte. Försök igen om en stund.', { cause: e });
				}
				if (answer.status === 400 || answer.status === 404) throw new CoopError(NO_STORE);
				const store = JSON.parse(answer.text) as { code?: unknown; name?: unknown };
				if (typeof store.code !== 'string' || typeof store.name !== 'string')
					throw new CoopError('Coop svarade i ett format appen inte känner igen.');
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
			withBrowser(binding, async (browser) => {
				const waiting = [...paths];
				const tab = async () => {
					const page = await newPage(browser);
					await page.setCookie(
						...store.cookies.map((c) => ({ ...c, domain: '.coop.se', path: '/', secure: true }))
					);
					for (let path = waiting.shift(); path; path = waiting.shift()) {
						await onread(path, await readDepartment(page, path, store.id));
					}
				};
				await Promise.all(Array.from({ length: Math.min(TABS, paths.length) }, tab));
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
		if (shown !== undefined && shown !== storeId) throw new StoreLostError();
		console.error(`Coop's department ${path} could not be read`, e);
		return null;
	}
}
