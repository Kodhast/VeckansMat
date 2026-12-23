import { fail } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { askFor } from '#lib/server/claude/claude.ts';
import { sortOffers } from '#lib/server/offer-ingredients.ts';
import { getDelivery, saveCoopStore } from '#lib/server/db/coop.ts';
import { CoopError } from '#lib/server/coop/pages.ts';
import { coopShop } from '#lib/server/coop/shop.ts';
import { getSettings, listPeople, saveSettings } from '#lib/server/db/household.ts';
import { getChain, listChains, setChainEnabled, setChainStore } from '#lib/server/db/offers.ts';
import { fetchChain, isStale, offerSites } from '#lib/server/offers/index.ts';
import { readSwitch, readTextColumns, type Settings } from '#lib/household.ts';
import { readPostcode } from '#lib/coop.ts';
import { hasStores, isChain, type Chain } from '#lib/offers.ts';
import type { Actions, PageServerLoad } from './$types';

const NUMBERS = [
	'newDishesPerWeek',
	'lunchboxExtraPortions',
	'repeatWeeks',
	'favouriteRepeatWeeks'
] as const;

export const load: PageServerLoad = async () => {
	const [people, settings, chains, delivery] = await Promise.all([
		listPeople(env.DB),
		getSettings(env.DB),
		listChains(env.DB),
		getDelivery(env.DB)
	]);
	return { people, settings, chains, delivery };
};

/** The chain the form names, or null when it names none. */
function chainOf(form: FormData): Chain | null {
	const chain = form.get('chain');
	return isChain(chain) ? chain : null;
}

/** Fetches the chain's offers when it has none from this week, and answers with how it went. */
async function fetchIfStale(chain: Chain) {
	if (isStale(await getChain(env.DB, chain), new Date())) {
		await fetchChain(env.DB, chain, offerSites(env));
		// After the answer, so choosing a store is not slower for it.
		waitUntil(sortOffers(env.DB, askFor('offer')));
	}
	return { chain: await getChain(env.DB, chain) };
}

export const actions: Actions = {
	settings: async ({ request }) => {
		const form = await request.formData();
		// Only what the form sent is saved, so a missing field never resets a setting.
		const settings: Partial<Settings> = {};
		if (form.has('menuRules')) settings.menuRules = String(form.get('menuRules'));
		for (const key of NUMBERS) if (form.has(key)) settings[key] = Number(form.get(key));
		if (form.has('memberPrices'))
			settings.memberPrices = readSwitch(String(form.get('memberPrices')));
		if (form.has('textListColumns'))
			settings.textListColumns = readTextColumns(String(form.get('textListColumns')));
		try {
			await saveSettings(env.DB, settings);
		} catch (e) {
			if (e instanceof RangeError)
				return fail(400, { error: 'Det gick inte att spara. Ladda om sidan och försök igen.' });
			throw e;
		}
	},

	/** Asks Coop which store delivers to the postcode, for the product numbers (#266). */
	postcode: async ({ request }) => {
		const postcode = readPostcode(String((await request.formData()).get('postcode') ?? ''));
		if (!postcode) return fail(400, { error: 'Skriv postnumret med fem siffror.' });
		try {
			await saveCoopStore(env.DB, postcode, await coopShop(env).findStore(postcode), new Date());
		} catch (e) {
			if (!(e instanceof CoopError)) throw e;
			// A postcode Coop does not deliver to is no fault.
			if (e.cause) console.error("Coop's store was not found", e);
			return fail(502, { error: e.message });
		}
		return { delivery: await getDelivery(env.DB) };
	},

	/** Switches a chain on or off. Switched on, it is fetched at once if it can be. */
	chain: async ({ request }) => {
		const form = await request.formData();
		const chain = chainOf(form);
		if (!chain) return fail(400, { error: 'Okänd kedja.' });
		const enabled = form.get('enabled') === 'true';
		await setChainEnabled(env.DB, chain, enabled);
		return enabled ? fetchIfStale(chain) : { chain: await getChain(env.DB, chain) };
	},

	/** Chooses the chain's store, and fetches its offers at once. */
	store: async ({ request }) => {
		const form = await request.formData();
		const chain = chainOf(form);
		const id = String(form.get('id') ?? '').trim();
		const name = String(form.get('name') ?? '').trim();
		if (!chain || !hasStores(chain) || !id || !name) {
			return fail(400, { error: 'Det gick inte att välja butiken. Försök igen.' });
		}
		await setChainStore(env.DB, chain, id, name);
		return fetchIfStale(chain);
	}
};
