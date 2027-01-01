<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import BackButton from '#lib/BackButton.svelte';
	import CoopOffer from '#lib/CoopOffer.svelte';
	import Icon from '#lib/Icon.svelte';
	import ItemSheet from '#lib/ItemSheet.svelte';
	import Snackbar from '#lib/Snackbar.svelte';
	import { byItem, currentOffer, groupOf, itemKey, productText } from '#lib/coop.ts';
	import { cleanText, plural } from '#lib/names.ts';
	import type { ShoppingItem } from '#lib/server/db/shopping.ts';
	import { BY_HAND, HOME, inStoreOrder, shoppingText, stepAmount } from '#lib/shopping.ts';
	import { ShoppingList } from '#lib/shoppingList.svelte.ts';
	import { isoWeek } from '#lib/weeks.ts';
	import type { PageProps } from './$types';

	// Everything left to buy, gone through before it is sent as text (#256): change amounts, remove
	// and add. The changes are saved in the list Handla shows.
	let { data }: PageProps = $props();

	const list = new ShoppingList(() => data);
	let toBuy = $derived(inStoreOrder(list.items.filter((item) => !item.checked)));
	let byHand = $derived(toBuy.filter((item) => item.origin === 'hand'));
	let others = $derived(toBuy.filter((item) => item.origin !== 'hand'));
	let groups = $derived(
		[
			{ title: BY_HAND, items: byHand, adding: list.adding },
			{ title: 'Butiken', items: others.filter((item) => item.section !== HOME), adding: [] },
			{
				title: 'Har ni det hemma?',
				items: others.filter((item) => item.section === HOME),
				adding: []
			}
		].filter((group) => group.items.length || group.adding.length)
	);

	// Struck items can be put back until the review is left or the list is sent, and are deleted
	// then. If the app is closed instead they are still on the list.
	const struck = new SvelteSet<number>();
	const isKept = (item: ShoppingItem) => !struck.has(item.id);
	let rows = $derived([
		...byHand.filter(isKept),
		...list.adding.map((text) => ({ text, amount: null })),
		...others.filter(isKept)
	]);

	// The products at Coop, when the text has their number or price (#266).
	let choices = $derived(data.choices && byItem(data.choices));
	const choiceOf = (text: string) => choices?.get(itemKey(text));
	let coopStatus = $derived.by(() => {
		if (!choices) return null;
		const count = (group: string) =>
			rows.filter((row) => groupOf(choiceOf(row.text)) === group).length;
		const lacks = data.columns.includes('number') ? 'artikelnummer' : 'pris';
		const waiting = count('waiting');
		if (waiting)
			return {
				title: `${plural(waiting, 'vara', 'varor')} saknar ${lacks}`,
				detail:
					'Claude föreslår en vara hos Coop för var och en. Första gången tar det någon minut.',
				button: 'Välj varor hos Coop'
			};
		const old = rows.filter((row) => choiceOf(row.text)?.isOld).length;
		if (old && data.columns.includes('price'))
			return {
				title: `${plural(old, 'pris', 'priser')} från Coop är gamla`,
				detail: 'De läses om när du öppnar varorna.',
				button: 'Hämta nya priser'
			};
		const [check, none] = [count('check'), count('none')];
		// Their prices cannot be read again, so they are not fetched but told of.
		const unseen = rows.filter((row) => choiceOf(row.text)?.isUnseen).length;
		const details = [
			check && none ? `${plural(none, 'vara', 'varor')} hittades inte hos Coop.` : '',
			unseen && data.columns.includes('price')
				? unseen === 1
					? '1 pris är gammalt, eftersom varan inte längre syns hos Coop.'
					: `${unseen} priser är gamla, eftersom varorna inte längre syns hos Coop.`
				: ''
		];
		return {
			title: check
				? `${plural(check, 'vara', 'varor')} att titta extra på`
				: none
					? `${plural(none, 'vara', 'varor')} utan ${lacks}`
					: `Alla varor har ${lacks}`,
			detail: details.filter(Boolean).join(' '),
			button: 'Se varorna hos Coop'
		};
	});

	/** Deletes what is struck. What could not be deleted stands as before, and the page says so. */
	function removeStruck() {
		if (!struck.size) return;
		// Hidden until deleted, so they are not seen unstruck.
		list.remove([...struck]);
		struck.clear();
	}

	// Handla reads the list, so it is not gone to until everything is saved, and not at all when
	// something was not. Going back once more leaves without waiting.
	let leaving = $state(false);
	beforeNavigate(async (navigation) => {
		if (navigation.willUnload || (!struck.size && !list.saving)) return;
		if (leaving) {
			leaving = false;
			return;
		}
		navigation.cancel();
		leaving = true;
		removeStruck();
		const saved = await list.settled();
		if (!leaving) return;
		leaving = false;
		if (!saved) return;
		if (navigation.type === 'popstate') history.go(navigation.delta);
		// To Handla only by the arrow when the review was opened by itself, which it takes the place
		// of; the products at Coop come back here.
		else if (navigation.to) {
			const replace = navigation.to.route.id === '/handla';
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- a view already resolved
			goto(navigation.to.url, { replace });
		}
	});

	let draft = $state('');
	function add(event: SubmitEvent) {
		event.preventDefault();
		const text = cleanText(draft);
		if (text) list.add(text);
		draft = '';
	}

	let copied = $state(false);
	let sendFailed = $state(false);
	async function send() {
		const text = shoppingText(
			rows.map(({ text, amount }) => {
				const product = choiceOf(text)?.product;
				return { text, amount, number: product?.ean, price: product?.price };
			}),
			data.columns
		);
		sendFailed = false;
		// What is struck can still be put back when the list was not sent.
		if (await share(text)) removeStruck();
	}

	/** Opens the phone's share sheet, or copies the text where there is none; answers whether it did. */
	async function share(text: string): Promise<boolean> {
		try {
			if (navigator.share) {
				await navigator.share({ text });
				return true;
			}
		} catch (e) {
			// Closed without choosing where to send it.
			if (e instanceof DOMException && e.name === 'AbortError') return false;
		}
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			return true;
		} catch {
			sendFailed = true;
			return false;
		}
	}
</script>

<svelte:head>
	<title>Gå igenom listan – Veckans mat</title>
</svelte:head>

{#snippet stepper(item: ShoppingItem, direction: 1 | -1)}
	{const amount = $derived(item.amount ?? '')}
	<button
		type="button"
		class="kh-icon-btn step"
		aria-label="{direction > 0 ? 'Mer' : 'Mindre'}: {item.text}"
		disabled={stepAmount(amount, direction) === amount}
		onclick={() => list.step(item, direction)}
	>
		<Icon name={direction > 0 ? 'add' : 'remove'} />
	</button>
{/snippet}

<header class="kh-topbar">
	<BackButton home="{resolve('/handla')}?vecka={data.weekStart}" />
	<h1 class="kh-topbar__title"><kh-dots></kh-dots><span>Gå igenom listan</span></h1>
</header>

<main class="page">
	<p class="hint" role="status">
		{#if leaving}Sparar …{:else}{plural(rows.length, 'vara', 'varor')} · vecka {isoWeek(
				data.weekStart
			).week}{/if}
	</p>

	{#if coopStatus && rows.length}
		<section class="banner coop" aria-label="Varor hos Coop">
			<strong>{coopStatus.title}</strong>
			{#if coopStatus.detail}<span>{coopStatus.detail}</span>{/if}
			<a class="kh-btn kh-btn--secondary" href="{resolve('/handla/coop')}?vecka={data.weekStart}">
				{coopStatus.button}
			</a>
		</section>
	{/if}

	<form class="add" onsubmit={add}>
		<Icon name="add" />
		<input
			bind:value={draft}
			aria-label="Lägg till en vara"
			placeholder="Lägg till en vara"
			autocomplete="off"
			enterkeyhint="done"
			maxlength="200"
		/>
	</form>

	{#if list.failed}
		<p class="error" role="alert">Det gick inte att spara. Kontrollera nätet och försök igen.</p>
	{/if}

	{#each groups as group (group.title)}
		<h2>{group.title}</h2>
		<ul class="kh-card" aria-label={group.title}>
			{#each group.items as item (item.id)}
				{const product = $derived(choiceOf(item.text)?.product)}
				<li>
					{#if isKept(item)}
						<span class="text">{item.text}</span>
						{@render stepper(item, -1)}
						<button
							type="button"
							class={['amount', !item.amount && 'none']}
							aria-label="Ändra mängd: {item.text}"
							onclick={() => (list.editing = { item, focus: 'amount' })}
						>
							{item.amount || '+ mängd'}
						</button>
						{@render stepper(item, 1)}
						<button
							type="button"
							class="kh-icon-btn"
							aria-label="Ta bort {item.text}"
							onclick={() => struck.add(item.id)}
						>
							<Icon name="delete" />
						</button>
						<!-- Beside the amount, so that one more can be added for an offer for several (#282). -->
						{#if product && currentOffer(product.offers)}
							<span class="offer">
								<CoopOffer {product} />
								<span class="product">{productText(product)}</span>
							</span>
						{/if}
					{:else}
						<s class="text">{item.text}</s>
						<button
							type="button"
							class="kh-btn kh-btn--text kh-btn--compact"
							aria-label="Ångra: {item.text}"
							onclick={() => struck.delete(item.id)}
						>
							Ångra
						</button>
					{/if}
				</li>
			{/each}
			{#each group.adding as text, i (i)}<li><span class="text pending">{text}</span></li>{/each}
		</ul>
	{:else}
		<p class="hint">Inget är kvar att köpa.</p>
	{/each}
</main>

<div class="send">
	{#if sendFailed}
		<p class="error" role="alert">Det gick inte att skicka eller kopiera listan. Försök igen.</p>
	{/if}
	<button
		type="button"
		class="kh-btn kh-btn--primary kh-btn--block"
		disabled={!rows.length}
		onclick={send}
	>
		<Icon name="share" />Klar, skicka listan
	</button>
</div>

<ItemSheet {list} />

{#if copied}
	<Snackbar text="Listan är kopierad" onclose={() => (copied = false)} />
{/if}

<style>
	.coop {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	.coop strong {
		font: var(--kh-type-item-title);
	}

	.coop a {
		margin-block-start: var(--kh-space-s);
	}

	h2 {
		margin: var(--kh-space-xs) 0 0 var(--kh-space-xs);
		font: var(--kh-type-item-subtitle);
		font-weight: 600;
		color: var(--kh-on-surface-variant);
	}

	.add {
		height: 3.375rem;
		padding: 0 var(--kh-space-l);
		border: 1px solid var(--kh-outline);
		border-radius: var(--kh-radius-pill);
		background: var(--kh-card);
		color: var(--kh-on-surface-variant);
		display: flex;
		align-items: center;
		gap: var(--kh-space-m);
	}

	.add:focus-within {
		border-color: var(--kh-primary);
		box-shadow: inset 0 0 0 1px var(--kh-primary);
	}

	.add input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--kh-on-surface);
		font: var(--kh-type-body);
	}

	ul {
		margin: 0;
		padding: 0;
		gap: 0;
		list-style: none;
		overflow: hidden;
	}

	li {
		min-height: 56px;
		padding: 0 var(--kh-space-xs) 0 var(--kh-space-l);
		background: var(--kh-row-tint);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}

	li + li {
		border-top: 1px solid var(--kh-outline-variant);
	}

	.text {
		flex: 1;
		min-width: 0;
		padding-block: var(--kh-space-s);
		font: var(--kh-type-item-title);
		overflow-wrap: anywhere;
	}

	s,
	.pending {
		color: var(--kh-on-surface-variant);
	}

	li .kh-icon-btn {
		flex: none;
		width: 44px;
		color: var(--kh-on-surface-variant);
	}

	li .step:not(:disabled) {
		color: var(--kh-primary);
	}

	li .step:disabled {
		opacity: 0.4;
	}

	li :global(svg) {
		width: 1.25rem;
	}

	/* Under the item, on a line of its own. */
	.offer {
		flex: 0 0 100%;
		min-width: 0;
		margin-top: calc(-1 * var(--kh-space-s));
		padding: 0 var(--kh-space-m) var(--kh-space-s) 0;
		display: flex;
		align-items: center;
		gap: var(--kh-space-s);
	}

	.offer > :global(:first-child) {
		flex: none;
		margin: 0;
		align-self: center;
	}

	.product {
		min-width: 0;
		font: var(--kh-type-item-subtitle);
		color: var(--kh-on-surface-variant);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.amount {
		min-width: 4rem;
		max-width: 7rem;
		min-height: 48px;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: var(--kh-type-item-subtitle);
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	.amount:focus-visible {
		outline: 2px solid var(--kh-primary);
		border-radius: var(--kh-radius-row);
	}

	.amount.none {
		color: var(--kh-primary);
	}

	/* The view's one main action stays at the thumb while the list scrolls behind it. */
	.send {
		position: sticky;
		bottom: 0;
		z-index: 1;
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--kh-space-m) var(--kh-space-l)
			calc(var(--kh-space-l) + env(safe-area-inset-bottom));
		background: var(--app-page);
		display: flex;
		flex-direction: column;
		gap: var(--kh-space-m);
	}
</style>
