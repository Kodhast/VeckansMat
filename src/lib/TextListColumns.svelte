<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import CoopDelivery from '#lib/CoopDelivery.svelte';
	import Icon from '#lib/Icon.svelte';
	import { hold, postAction, putAway } from '#lib/actions.ts';
	import type { CoopDelivery as Delivery } from '#lib/coop.ts';
	import { TEXT_COLUMNS, usesCoop, type TextColumn } from '#lib/household.ts';
	import { moved, reorderHandle } from '#lib/reorder.ts';
	import { shoppingText } from '#lib/shopping.ts';

	// What each row of the shopping list has when it is sent as text, and in which order (#264).
	let {
		saved,
		delivery
	}: {
		saved: readonly TextColumn[];
		/** The postcode Coop delivers to, and from which store, when one is written in. */
		delivery: Delivery | null;
	} = $props();

	const LABELS: Record<TextColumn, string> = {
		number: 'Artikelnummer',
		text: 'Namn',
		amount: 'Mängd',
		price: 'Pris'
	};
	const DETAILS: Partial<Record<TextColumn, string>> = {
		number: 'Från den valda varan hos Coop',
		text: 'Alltid med',
		price: 'Per förpackning eller kilo, från Coop'
	};

	// Changed at once, and saved right after.
	let columns = $derived(saved);
	let left = $derived(TEXT_COLUMNS.filter((column) => !columns.includes(column)));
	let example = $derived(
		shoppingText(
			[{ number: '2000000000042', text: 'Mjölk', amount: '3 st', price: '12,95 kr' }],
			columns
		)
	);
	let failed = $state(false);

	let drag = $state<{ from: number; top: number; gap: number | null } | null>(null);

	let stored = $derived(saved);
	let saving = false;

	/** Shows the columns and saves them, one save at a time, so the last order is the one kept. */
	async function change(next: readonly TextColumn[]) {
		columns = next;
		if (saving) return;
		saving = true;
		await hold(saveLatest());
		saving = false;
	}

	async function saveLatest() {
		while (columns !== stored) {
			const sent = columns;
			const fields = { textListColumns: sent.join() };
			// Named, as the page may have been left before a waiting change is sent.
			const answer = postAction('settings', fields, resolve('/installningar'));
			// Put away, the app may be closed, so a waiting change does not wait for the answer.
			let result = await Promise.race([answer, putAway()]);
			if (columns === sent) result = await answer;
			const done = result?.type === 'success';
			if (done) stored = sent;
			// Changed again meanwhile, that is sent next, whatever became of this one.
			if (columns !== sent) continue;
			failed = !done;
			if (failed) {
				columns = stored;
				// A row being dragged may be another one now, or gone.
				drag = null;
			}
		}
	}

	/** Whether the row would move if it was dropped in the gap, which it does not next to itself. */
	const moves = (from: number, gap: number | null): gap is number =>
		gap !== null && gap !== from && gap !== from + 1;

	function hover(from: number, top: number, gap: number | null) {
		drag = { from, top, gap: moves(from, gap) ? gap : null };
	}

	function drop(from: number, gap: number | null) {
		drag = null;
		if (moves(from, gap)) change(moved(columns, from, gap));
	}

	async function step(event: KeyboardEvent, from: number) {
		const gap = event.key === 'ArrowUp' ? from - 1 : event.key === 'ArrowDown' ? from + 2 : null;
		if (gap === null) return;
		event.preventDefault();
		if (gap < 0 || gap > columns.length) return;
		const handle = event.currentTarget as HTMLElement;
		change(moved(columns, from, gap));
		// Moved in the page, the handle loses the focus.
		await tick();
		handle.focus();
	}
</script>

{#snippet text(column: TextColumn)}
	<span class="kh-row__text">
		<span class="kh-row__title">{LABELS[column]}</span>
		{#if DETAILS[column]}<span class="kh-row__subtitle">{DETAILS[column]}</span>{/if}
	</span>
{/snippet}

{#snippet indicator(gap: number)}
	{#if drag?.gap === gap}<li class="kh-reorder__indicator" data-drop-target></li>{/if}
{/snippet}

<p class="note">
	Det här följer med på varje rad när ni skickar inköpslistan. Dra i prickarna för att ändra
	ordningen.
</p>

<h3 id="text-list-with">Ska vara med</h3>
<section class="kh-card rows">
	<ul class="kh-reorder" aria-labelledby="text-list-with">
		{#each columns as column, i (column)}
			{@render indicator(i)}
			<li class="kh-row" data-row data-dragging={drag?.from === i ? '' : undefined}>
				{#if column === 'text'}
					<span class="no-button"></span>
				{:else}
					<button
						type="button"
						class="kh-icon-btn"
						aria-label="Ta bort {LABELS[column]}"
						onclick={() => change(columns.filter((c) => c !== column))}
					>
						<Icon name="removeCircle" />
					</button>
				{/if}
				{@render text(column)}
				<button
					type="button"
					class="kh-icon-btn kh-reorder__handle"
					aria-label="Flytta {LABELS[column]}"
					onkeydown={(event) => step(event, i)}
					{@attach reorderHandle(
						(top, gap) => hover(i, top, gap),
						(gap) => drop(i, gap)
					)}
				>
					<Icon name="grip" />
				</button>
			</li>
		{/each}
		{@render indicator(columns.length)}
		{#if drag}
			{@const column = columns[drag.from]}
			<li class="kh-row kh-reorder__preview" style:top="{drag.top}px" aria-hidden="true">
				<span class="no-button">
					{#if column !== 'text'}<Icon name="removeCircle" />{/if}
				</span>
				{@render text(column)}
				<span class="no-button"><Icon name="grip" /></span>
			</li>
		{/if}
	</ul>
</section>

<h3 id="text-list-without">Ska inte vara med</h3>
<section class="kh-card rows">
	<ul class="kh-reorder" aria-labelledby="text-list-without">
		{#each left as column (column)}
			<li class="kh-row">
				<button
					type="button"
					class="kh-icon-btn add"
					aria-label="Lägg till {LABELS[column]}"
					onclick={() => change([...columns, column])}
				>
					<Icon name="addCircle" />
				</button>
				{@render text(column)}
			</li>
		{:else}
			<li class="kh-row"><span class="kh-row__subtitle">Allt är med</span></li>
		{/each}
	</ul>
</section>

<section class="kh-card example" aria-label="Så blir en rad">
	<span class="kh-row__subtitle">Så blir en rad</span>
	<span class="example-row">{example}</span>
</section>
{#if usesCoop(columns)}<CoopDelivery saved={delivery} />{/if}
{#if failed}
	<p class="error-text" role="alert">Det gick inte att spara. Försök igen.</p>
{/if}
<p class="note">Sparas direkt och gäller hela hushållet.</p>

<style>
	h3 {
		margin: var(--kh-space-xs) 0 calc(-1 * var(--kh-space-xs)) var(--kh-space-xs);
		font: var(--kh-type-item-subtitle);
		color: var(--kh-on-surface-variant);
	}

	.rows {
		padding: var(--kh-space-xs);
	}

	.kh-reorder {
		position: relative;
	}

	/* The buttons have air of their own around the icon. */
	.kh-row:has(.kh-icon-btn),
	.kh-reorder__preview {
		padding-inline: 0;
		gap: var(--kh-space-xs);
	}

	.kh-icon-btn {
		color: var(--kh-on-surface-variant);
	}

	.kh-icon-btn.add {
		color: var(--kh-primary);
	}

	/* As wide as a button, so the names stand in line. */
	.no-button {
		flex: none;
		inline-size: 48px;
		display: grid;
		place-items: center;
		color: var(--kh-on-surface-variant);
	}

	.kh-reorder__preview {
		position: absolute;
		inset-inline: 0;
		z-index: 1;
		pointer-events: none;
	}

	.example {
		gap: var(--kh-space-xs);
	}

	.example-row {
		white-space: pre;
		tab-size: 16;
	}
</style>
