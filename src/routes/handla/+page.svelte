<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import AddItemSheet from '#lib/AddItemSheet.svelte';
	import { onFabRequest } from '#lib/fabMenu.ts';
	import FoldCard from '#lib/FoldCard.svelte';
	import Icon from '#lib/Icon.svelte';
	import ItemSheet from '#lib/ItemSheet.svelte';
	import ShoppingRow from '#lib/ShoppingRow.svelte';
	import Snackbar from '#lib/Snackbar.svelte';
	import WeekHeader from '#lib/WeekHeader.svelte';
	import type { ShoppingItem } from '#lib/server/db/shopping.ts';
	import { plural } from '#lib/names.ts';
	import {
		BASKET_LOOK,
		BY_HAND,
		dishesOf,
		HAND_LOOK,
		inStoreOrder,
		lookOf,
		questionOf,
		type Look
	} from '#lib/shopping.ts';
	import { ShoppingList } from '#lib/shoppingList.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const list = new ShoppingList(() => data);

	// A tap shows at once, before the server has answered.
	let pendingChecked = $state<Record<number, boolean>>({});
	let addOpen = $state(false);
	onFabRequest('add-item', () => (addOpen = true));
	// Per week, so that the other week shows its own list meanwhile.
	let makingWeeks = $state<Record<string, boolean>>({});
	let making = $derived(!!makingWeeks[data.weekStart]);
	// The latest item put in the basket, which the snackbar can undo.
	let basketed = $state<ShoppingItem | null>(null);
	// An item is deleted for good, so the dialog asks first (android-ui #140).
	let deleting = $state<ShoppingItem | null>(null);
	let question: HTMLDialogElement | undefined = $state();
	// Why Claude made no list, per week; then the list is the recipes' lines.
	let listErrors = $state<Record<string, 'failed' | 'limit'>>({});
	// Per week, the week as it was when the household chose not to update the list; a later
	// change to the week asks again.
	let notNow = $state<Record<string, string>>({});
	let listError = $derived(listErrors[data.weekStart]);

	const isChecked = (item: ShoppingItem) => pendingChecked[item.id] ?? item.checked;
	let toBuy = $derived(list.items.filter((item) => !isChecked(item)));
	let basket = $derived(list.items.filter(isChecked));

	// Written by hand first, under the field they are written in, then the store's sections in
	// their order; a list of the recipes' lines has a heading per dish.
	let groups = $derived(
		Map.groupBy(inStoreOrder(toBuy), (item) =>
			item.origin === 'hand' ? BY_HAND : (item.section ?? '')
		)
	);
	const looks: Record<string, Look> = { [BY_HAND]: HAND_LOOK };

	// What the popup says about a text or an amount changed by hand.
	function noteOf(item: ShoppingItem): string {
		const claude = item.origin === 'claude';
		const notes = [
			item.textBefore &&
				(claude ? `Claude skrev ${item.textBefore}.` : `Först ${item.textBefore}.`),
			item.amountEdited &&
				(claude ? 'Claude räknade ' : 'Först ') + `${item.amountBefore ?? 'ingen mängd'}.`
		].filter(Boolean);
		return notes.length ? `Ändrad för hand. ${notes.join(' ')}` : '';
	}

	// The cards folded away, which each phone remembers. The basket starts folded.
	const BASKET = 'I korgen';
	const FOLDED_KEY = 'handla-stangda';
	let folded = $state<Record<string, boolean>>({ [BASKET]: true });
	$effect(() => {
		try {
			const stored = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? 'null');
			if (stored && typeof stored === 'object') folded = stored;
		} catch {
			// Nothing remembered, or no storage.
		}
	});
	function fold(title: string, open: boolean) {
		folded[title] = !open;
		try {
			localStorage.setItem(FOLDED_KEY, JSON.stringify(folded));
		} catch {
			// Remembered for this visit only.
		}
	}

	// How far the shopping has come, as a wavy line that grows over a straight one.
	let progress = $derived(
		toBuy.length + basket.length ? basket.length / (toBuy.length + basket.length) : 0
	);
	const WAVE_WIDTH = 154;
	let wave = $derived.by(() => {
		const end = 3 + Math.round((WAVE_WIDTH * progress) / 6) * 6;
		let d = 'M3 4';
		for (let x = 3; x < end; x += 6) d += ' q1.5 -3 3 0 t3 0';
		return { d: end > 3 ? d : '', track: `M${end > 3 ? end + 4 : 3} 4 H157` };
	});

	let onlyName = $derived(data.dishes.filter((dish) => !dish.hasIngredients));
	let isEmpty = $derived(list.items.length === 0 && list.adding.length === 0);

	async function make() {
		const weekStart = data.weekStart;
		makingWeeks[weekStart] = true;
		delete listErrors[weekStart];
		const result = await list.make();
		if (result?.type === 'failure') {
			listErrors[weekStart] = result.data?.shoppingError as 'failed' | 'limit';
		}
		// A new list changes the whole page, so it loads again.
		await invalidateAll();
		delete makingWeeks[weekStart];
	}

	async function check(item: ShoppingItem, checked: boolean) {
		pendingChecked[item.id] = checked;
		if (checked) basketed = item;
		else if (basketed?.id === item.id) basketed = null;
		await list.post('check', { id: item.id, checked: String(checked) });
		// A newer tap on the same item stays until its own answer comes.
		if (pendingChecked[item.id] === checked) delete pendingChecked[item.id];
	}

	// How many items ask, and how many did when the notice was closed, per week on this phone; it
	// comes back when more ask.
	let asking = $derived(toBuy.filter((item) => item.amountChange).length);
	const CLOSED_KEY = 'handla-fragor-stangda';
	let closedAt = $state<Record<string, number>>({});
	$effect(() => {
		try {
			const stored = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? 'null');
			if (stored && typeof stored === 'object') closedAt = stored;
		} catch {
			// Nothing remembered, or no storage.
		}
	});
	function closeAsking() {
		closedAt[data.weekStart] = asking;
		try {
			localStorage.setItem(CLOSED_KEY, JSON.stringify(closedAt));
		} catch {
			// Closed for this visit only.
		}
	}

	function askRemove(item: ShoppingItem) {
		deleting = item;
		// Escape and back leave the last answer in place, which would delete the next item too.
		if (question) question.returnValue = '';
		question?.showModal();
	}

	// The answer is the value of the button that closed the dialog; Avbryt and Escape have none.
	function answerRemove() {
		if (deleting && question?.returnValue === 'delete') remove(deleting);
	}

	function remove(item: ShoppingItem) {
		basketed = null;
		list.remove([item.id]);
	}

	// The review reads the list, so what was just ticked off is saved first.
	let waiting = $state(false);
	async function review() {
		waiting = true;
		const saved = await list.settled();
		waiting = false;
		if (saved) goto(resolve(`/handla/genomgang?vecka=${data.weekStart}`));
	}

	function undoCheck(actionTaken: boolean) {
		if (!basketed) return;
		const item = basketed;
		basketed = null;
		if (actionTaken) check(item, false);
	}
</script>

<svelte:head>
	<title>Handla – Veckans mat</title>
</svelte:head>

{#snippet row(item: ShoppingItem)}
	<ShoppingRow
		text={item.text}
		textEdited={!!item.textBefore}
		amount={item.amount}
		amountEdited={item.amountEdited}
		question={questionOf(item)}
		note={noteOf(item)}
		dishes={dishesOf(item)}
		checked={isChecked(item)}
		oncheck={(checked) => check(item, checked)}
		onamount={() => (list.editing = { item, focus: 'amount' })}
		onedit={() => (list.editing = { item, focus: 'text' })}
		onremove={() => askRemove(item)}
	/>
{/snippet}

<WeekHeader
	title="Handla"
	weekStart={data.weekStart}
	thisWeek={data.thisWeek}
	nextWeek={data.nextWeek}
>
	{#snippet actions()}
		{#if toBuy.length && !making}
			<button
				type="button"
				class="kh-icon-btn"
				aria-label="Skicka listan"
				disabled={waiting}
				onclick={review}
			>
				<Icon name="share" />
			</button>
		{/if}
		{#if !isEmpty}
			<button
				type="button"
				class="kh-icon-btn"
				aria-label="Gör om listan från veckan"
				disabled={making}
				onclick={make}
			>
				<Icon name="refresh" />
			</button>
		{/if}
	{/snippet}
</WeekHeader>

<main class="page">
	{#if toBuy.length || basket.length}
		<div class="progress">
			<svg
				role="img"
				aria-label="{basket.length} av {toBuy.length + basket.length} i korgen"
				width="160"
				height="8"
				viewBox="0 0 160 8"
			>
				{#if wave.d}<path class="wave" d={wave.d} />{/if}
				<path class="track" d={wave.track} />
			</svg>
			<span>{toBuy.length} kvar · {basket.length} i korgen</span>
		</div>
	{/if}

	{#if list.failed}
		<p class="error" role="alert">Det gick inte att spara. Kontrollera nätet och försök igen.</p>
	{/if}

	{#if !making && asking > (closedAt[data.weekStart] ?? 0)}
		<section class="kh-notice asking">
			<span class="kh-notice__text">
				<strong class="kh-notice__title">
					{plural(asking, 'vara du ändrat har', 'varor du ändrat har')} fått ändrade rätter
				</strong>
				<span class="hint">Tryck på mängden och välj din eller Claudes.</span>
			</span>
			<button type="button" class="kh-icon-btn" aria-label="Stäng" onclick={closeAsking}>
				<Icon name="close" />
			</button>
		</section>
	{/if}

	<div class="kh-cards">
		{#if making}
			<!-- No notice while the list is being made. -->
		{:else if listError}
			<section class="kh-card notice">
				<p>
					{listError === 'limit'
						? 'Appen har använt Claude så mycket som månadens tak tillåter'
						: 'Claude kunde inte göra listan just nu'}, så här står ingredienserna rätt för rätt som
					de står i recepten.
				</p>
				<button type="button" class="kh-btn kh-btn--outlined kh-btn--compact" onclick={make}>
					Försök igen
				</button>
			</section>
		{:else if data.changed && notNow[data.weekStart] !== data.basis}
			<section class="kh-card kh-card--tone notice changed">
				<h2>Veckan har ändrats</h2>
				<p>Det du skrivit själv och det som ligger i korgen står kvar när listan uppdateras.</p>
				<div class="buttons">
					<button type="button" class="kh-btn kh-btn--compact" onclick={make}>
						Uppdatera listan
					</button>
					<button
						type="button"
						class="kh-btn kh-btn--text kh-btn--compact"
						onclick={() => (notNow[data.weekStart] = data.basis)}
					>
						Inte nu
					</button>
				</div>
			</section>
		{/if}

		{#if making}
			<div class="kh-card making">
				<div class="kh-loading"><kh-dots bouncing></kh-dots></div>
				<p role="status">Claude gör listan …</p>
				<p class="hint">Räknar om till veckans portioner och slår ihop det som behövs.</p>
			</div>
		{:else if isEmpty}
			<section class="kh-card empty">
				{#if data.dishes.length === 0}
					<h2>Veckan har inga rätter än</h2>
					<p class="hint">Skriv in veckan först, så blir listan av rätternas ingredienser.</p>
					<a href="{resolve('/')}?vecka={data.weekStart}">Till veckan</a>
				{:else}
					<h2>Ingen inköpslista för veckan än</h2>
					<p class="hint">
						Claude läser veckans rätter, räknar om till rätt antal portioner och slår ihop det som
						behövs till en lista sorterad efter butikens avdelningar.
					</p>
					<p class="hint">
						{plural(data.dishes.length - onlyName.length, 'rätt har', 'rätter har')} ingredienser.
						{#if onlyName.length}
							{plural(onlyName.length, 'rätt har', 'rätter har')} bara namn, och Claude gissar vad som
							brukar behövas och skriver in det i rätten.
						{/if}
					</p>
					<button type="button" class="kh-btn" onclick={make}>
						<Icon name="suggest" />Gör inköpslistan
					</button>
				{/if}
			</section>
		{:else}
			{#if list.adding.length && !groups.has(BY_HAND)}
				<FoldCard title={BY_HAND} look={HAND_LOOK}>
					<ul aria-label="Sparas">
						{#each list.adding as text, i (i)}<li class="pending">{text}</li>{/each}
					</ul>
				</FoldCard>
			{/if}
			{#each groups as [title, items] (title)}
				<FoldCard
					{title}
					look={looks[title] ?? lookOf(title)}
					count={items.length}
					bind:open={() => !folded[title], (open) => fold(title, open)}
				>
					<ul>
						{#if title === BY_HAND}
							{#each list.adding as text, i (i)}<li class="pending">{text}</li>{/each}
						{/if}
						{#each items as item (item.id)}
							{@render row(item)}
						{/each}
					</ul>
				</FoldCard>
			{/each}

			{#if basket.length}
				<FoldCard
					title={BASKET}
					look={BASKET_LOOK}
					count={basket.length}
					bind:open={() => !folded[BASKET], (open) => fold(BASKET, open)}
				>
					<ul>
						{#each basket as item (item.id)}
							{@render row(item)}
						{/each}
					</ul>
				</FoldCard>
			{/if}
		{/if}
	</div>

	{#if onlyName.length && !isEmpty && !making}
		<p class="hint only-name">
			Bara namn, inget att lista:
			{#each onlyName as dish, i (dish.id)}<a
					href={resolve('/ratter/[id]', { id: String(dish.id) })}
				>
					{dish.name}
				</a>{i < onlyName.length - 1 ? ', ' : '.'}
			{/each}
		</p>
	{/if}
</main>

<AddItemSheet bind:open={addOpen} onadd={(text) => list.add(text)} />
<ItemSheet {list} />

{#key basketed}
	{#if basketed}
		<Snackbar text="{basketed.text} i korgen" action="Ångra" onclose={undoCheck} />
	{/if}
{/key}

<dialog
	bind:this={question}
	class="kh-dialog"
	aria-labelledby="delete-question"
	onclose={answerRemove}
>
	<h2 id="delete-question" class="kh-dialog__title">Radera {deleting?.text}?</h2>
	<p class="kh-dialog__text">Varan tas bort från listan för gott.</p>
	<form method="dialog" class="kh-dialog__actions">
		<button class="kh-btn kh-btn--text" value="">Avbryt</button>
		<button class="kh-btn kh-btn--destructive-text" value="delete">Radera</button>
	</form>
</dialog>

<style>
	.progress {
		margin: -0.5rem 0 0.25rem 0.25rem;
		display: flex;
		align-items: center;
		gap: 0.625rem;
		font-size: 0.8125rem;
		color: var(--kh-on-surface-variant);
	}

	.progress svg {
		flex-shrink: 0;
	}

	.progress path {
		fill: none;
		stroke-width: 3;
		stroke-linecap: round;
	}

	.wave {
		stroke: var(--kh-primary);
	}

	.track {
		stroke: var(--kh-primary-container);
	}

	ul {
		margin: 0;
		padding: 0 0 0.25rem;
		list-style: none;
	}

	/* Where the item's text will stand once it is saved, beside where its check will be. */
	.pending {
		min-height: 56px;
		padding-left: calc(var(--kh-space-m) * 2 + 48px);
		display: flex;
		align-items: center;
		font: var(--kh-type-item-title);
		color: var(--kh-on-surface-variant);
	}

	.kh-card h2 {
		margin: 0;
		font-size: 1rem;
	}

	.empty .kh-btn,
	.empty a {
		align-self: flex-start;
	}

	a {
		color: var(--kh-primary);
		font-weight: 500;
	}

	.only-name {
		margin: 0.25rem 0.25rem 0;
	}

	.making {
		align-items: center;
		text-align: center;
	}

	.making p {
		margin: 0;
	}

	/* The ✕ stands at the top, in the notice's own colour. */
	.asking .kh-icon-btn {
		align-self: flex-start;
		color: inherit;
	}

	.asking .hint {
		font: var(--kh-type-item-subtitle);
	}

	.notice {
		align-items: flex-start;
	}

	.notice p {
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	.notice.changed {
		color: var(--kh-on-primary-container);
	}

	.notice.changed .kh-btn--text {
		color: inherit;
	}

	.buttons {
		display: flex;
		gap: 0.5rem;
	}
</style>
