<script lang="ts">
	import { dragLine } from './drag.ts';
	import Icon from './Icon.svelte';
	import VoteButton from './VoteButton.svelte';
	import { offerText, type ChosenOffer } from './offers.ts';
	import { isDish, MEAL_LABELS, type Vote } from './recipes.ts';

	// A dinner or a lunch on the menu, which opens for writing when tapped. Claude's dishes have a
	// button that swaps them, and a new dish on a day that has passed one to vote on it instead.
	// A dish chosen for an offer shows its price tag instead of why, which opens the offers.
	// A dish that can be cooked has a pot at the end of its line, which opens it in Laga (#174).
	// A ring before the dish checks it off as eaten, and a dish held still for a moment can be
	// dragged to another day (#212).
	let {
		name,
		lunch = false,
		text,
		meta = '',
		swapped = false,
		swappable = false,
		swapping = false,
		busy = false,
		vote = null,
		offer = null,
		onedit,
		onoffer,
		onswap,
		onvote,
		cookHref,
		slot,
		done = false,
		ondone,
		dropping = false,
		onover,
		ondrop
	}: {
		/** The meal and the day, as "Middag måndag". */
		name: string;
		lunch?: boolean;
		text: string;
		/** A line under the dish, such as why Claude chose it. */
		meta?: string;
		/** Just swapped, which the line shows until the snackbar is gone. */
		swapped?: boolean;
		/** Claude's dish, which can be swapped. */
		swappable?: boolean;
		swapping?: boolean;
		/** Claude is busy with the week, so a swap must wait. */
		busy?: boolean;
		onedit: () => void;
		onswap: () => void;
		vote?: Vote | null;
		/** Given when the household may vote on the dish. */
		onvote?: (vote: Vote) => void;
		/** The offer the dish was chosen for. */
		offer?: ChosenOffer | null;
		onoffer?: () => void;
		/** Laga for the dish and day, given when the line is a dish that can be cooked. */
		cookHref?: string;
		/** The day and meal, which a dish dragged here is let go on. */
		slot: string;
		/** Checked off as eaten. */
		done?: boolean;
		/** Given when the line can be checked off and dragged, which an empty one cannot. */
		ondone?: () => void;
		/** A dish being dragged is over this line. */
		dropping?: boolean;
		onover?: (slot: string | null) => void;
		ondrop?: (slot: string) => void;
	} = $props();

	// Made once, so that the line being dragged is never torn down by the page changing around it.
	const drag = dragLine(
		(over) => onover?.(over),
		(to) => ondrop?.(to)
	);
</script>

<div
	class={[
		'menu-line',
		lunch && 'lunch',
		swapped && 'swapped',
		done && 'done',
		dropping && 'dropping'
	]}
	data-slot={slot}
	{@attach ondone ? drag : undefined}
>
	{#if ondone}
		<button
			type="button"
			class="check"
			aria-label="Bocka av {text} ({name.toLowerCase()})"
			aria-pressed={done}
			onclick={ondone}
		>
			<span class="ring">
				{#if done}<Icon name="check" />{/if}
			</span>
		</button>
	{:else}
		<span class="check" aria-hidden="true"></span>
	{/if}
	<div class="main">
		<button type="button" class="show" aria-label="{name}: {text || 'tom'}" onclick={onedit}>
			{#if lunch}<span class="label">{MEAL_LABELS.lunch}</span>{/if}
			<span class="text">
				<span class={['dish ink', !text && 'empty', text && !isDish(text) && 'other']}>
					{text || 'Skriv en rätt'}
				</span>
				{#if meta && !offer}<span class="reason ink">{meta}</span>{/if}
			</span>
		</button>
		{#if offer}
			<button
				type="button"
				class="offer"
				aria-label="Erbjudande: {offerText(offer)}. Visa veckans erbjudanden"
				onclick={onoffer}
			>
				<Icon name="tag" />{offerText(offer)}
			</button>
		{/if}
	</div>
	{#if onvote}
		<div class="vote"><VoteButton name={text} {vote} {onvote} /></div>
	{:else if swapping}
		<span class="swap waiting" role="status" aria-label="Byter {name}">
			<kh-dots bouncing></kh-dots>
		</span>
	{:else if swappable && !done}
		<button
			type="button"
			class="kh-icon-btn swap"
			aria-label="Byt {name}"
			disabled={busy}
			onclick={onswap}
		>
			<Icon name="swap" />
		</button>
	{/if}
	{#if cookHref && !done}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by Veckan, with the week and day after it -->
		<a class="kh-icon-btn cook" href={cookHref} aria-label="Laga {text}"><Icon name="cook" /></a>
	{/if}
</div>

<style>
	.menu-line {
		border-radius: 0.5rem;
		display: flex;
		align-items: flex-start;
		transition: background-color 0.3s;
		/* A finger held on a dish lifts it, rather than selecting its text. */
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}

	.lunch {
		--menu-dish-size: 1rem;
	}

	.swapped,
	.dropping {
		background: var(--kh-primary-container);
	}

	.dropping {
		outline: 2px solid var(--kh-primary);
	}

	/* Lifted under the finger, which finds the line below it through this one. */
	.menu-line:global([data-dragging]) {
		position: relative;
		z-index: 2;
		background: var(--menu-paper);
		box-shadow: 0 0.75rem 1.75rem rgb(60 30 15 / 0.28);
		rotate: -1.5deg;
		pointer-events: none;
	}

	/* The ring, as the shopping list's, in a square the size of a finger. */
	.check {
		flex-shrink: 0;
		width: var(--menu-check);
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: transparent;
		display: grid;
		place-items: center;
		cursor: pointer;
	}

	.ring {
		width: 1.375rem;
		height: 1.375rem;
		box-sizing: border-box;
		border: 2px solid var(--kh-primary);
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: var(--kh-on-primary);
	}

	.done .ring {
		background: var(--kh-primary);
	}

	.ring :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
	}

	/* Struck through in the theme's colour, as on a note. */
	.done .dish {
		color: var(--menu-empty);
		text-decoration: line-through 2px var(--kh-primary);
	}

	.main {
		flex-grow: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	.show {
		align-self: stretch;
		min-height: 2.75rem;
		padding: var(--menu-line-padding);
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		display: flex;
		align-items: baseline;
		gap: 0.375rem;
		cursor: pointer;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
	}

	.dish {
		font-family: var(--menu-script);
		font-size: var(--menu-dish-size);
		line-height: 1.3;
	}

	.empty {
		color: var(--menu-empty);
		font-style: italic;
	}

	.other {
		font-style: italic;
	}

	.reason {
		font-family: var(--menu-script);
		font-size: 0.8125rem;
		line-height: 1.3;
		color: var(--kh-on-surface-variant);
	}

	/* The price tag, under the dish where the reason would be. */
	.offer {
		margin: -0.25rem 0 0.375rem 0.25rem;
		min-height: 2rem;
		padding: 0.25rem 0.625rem;
		border: 0;
		border-radius: 0.625rem;
		background: var(--kh-primary-container);
		color: var(--kh-on-primary-container);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 500;
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		text-align: left;
		cursor: pointer;
	}

	.offer :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
		flex-shrink: 0;
	}

	.label {
		flex-shrink: 0;
		font-size: 0.75rem;
		color: var(--kh-on-surface-variant);
	}

	.swap {
		flex-shrink: 0;
		margin-top: 0.125rem;
		color: var(--kh-on-surface-variant);
	}

	.vote {
		flex-shrink: 0;
		align-self: center;
	}

	/* The pot in the theme's colour, as the days' names on the paper. */
	.cook {
		flex-shrink: 0;
		color: var(--kh-primary);
	}

	/* Where the swap button stood, as large. */
	.waiting {
		width: 3rem;
		height: 3rem;
		display: grid;
		place-items: center;
		--kh-dots-size: 6px;
	}
</style>
