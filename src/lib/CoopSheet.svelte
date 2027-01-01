<script lang="ts">
	import { resolve } from '$app/paths';
	import CoopOffer from './CoopOffer.svelte';
	import CoopLink from './CoopLink.svelte';
	import CoopPicture from './CoopPicture.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';
	import { itemKey, type CoopChoice, type CoopProduct } from './coop.ts';

	// Another product at Coop for an item, or none (#266).
	type Item = { text: string; amount: string | null };
	let {
		item,
		choice,
		onpick,
		onclose
	}: {
		item: Item | null;
		choice: CoopChoice | undefined;
		/** `isUnseen` when it is the one chosen before, which Coop's page no longer shows. */
		onpick: (item: Item, product: CoopProduct | null, isUnseen: boolean) => void;
		onclose: () => void;
	} = $props();

	// The sheet keeps the last item while it closes, so that its text does not go blank first.
	let shown = $state<Item | null>(null);
	let reason = $state('');
	let query = $state('');
	let found = $state<CoopProduct[]>([]);
	/** Searched is among what the app has read, and looked is at Coop too (#276). */
	let phase = $state<'searching' | 'searched' | 'looking' | 'looked'>('searched');
	let failed = $state('');
	/** The product marked; null is none, and undefined nothing yet. */
	let marked = $state<CoopProduct | null>();
	let field: HTMLInputElement;
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Only the latest search's answer is shown.
	let latest = 0;

	let opened: Item | null = null;
	$effect.pre(() => {
		if (item === opened) return;
		opened = item;
		if (!item) return;
		shown = item;
		reason = choice?.reason ?? '';
		marked = choice ? choice.product : undefined;
		query = '';
		found = [];
		search();
	});

	// What is marked stays in sight whatever is searched for.
	let listed = $derived(
		marked && !found.some((p) => p.ean === marked?.ean) ? [marked, ...found] : found
	);

	const detail = ({ brand, size }: CoopProduct) =>
		[brand, size].map((part) => part && `${part} · `).join('');

	function oninput() {
		clearTimeout(timer);
		// An answer to the words before is no longer waited for.
		latest++;
		phase = 'searching';
		failed = '';
		timer = setTimeout(search, 300);
	}

	/** Searches what the app has read, and says whether the answer is the one shown. */
	async function search() {
		clearTimeout(timer);
		if (!shown) return false;
		const asked = ++latest;
		phase = 'searching';
		failed = '';
		const query_ = new URLSearchParams({ vara: itemKey(shown.text), q: query.trim() });
		const answer = await fetch(`${resolve('/handla/coop/varor')}?${query_}`)
			.then((response) => (response.ok ? (response.json() as Promise<CoopProduct[]>) : null))
			.catch(() => null);
		if (asked !== latest) return false;
		phase = 'searched';
		if (!answer) failed = 'Det gick inte att söka. Försök igen.';
		found = answer ?? [];
		return !!answer;
	}

	/** Lets the app read the departments at Coop where it may be. Only when asked, as it takes of the
	 * day's browser time. */
	async function look() {
		if (!query.trim() || phase === 'looking' || phase === 'looked') return;
		// Enter may come before the search is done, and its hits are what is shown meanwhile.
		if (phase === 'searching' && !(await search())) return;
		const asked = ++latest;
		phase = 'looking';
		// The button may lie under a long list, but what is said about the look is above it.
		field.closest('dialog')?.scrollTo({ top: 0 });
		failed = '';
		const body = new FormData();
		body.append('q', query.trim());
		const answer = await fetch(resolve('/handla/coop/varor'), { method: 'POST', body })
			.then(
				(response) =>
					response.json() as Promise<{ products?: CoopProduct[]; error?: string | null }>
			)
			.catch(() => null);
		if (asked !== latest) return;
		// What Coop did not answer about is only told when nothing new was found.
		const isNew = answer?.products?.some((p) => !found.some(({ ean }) => ean === p.ean));
		if (answer?.products && (isNew || !answer.error)) {
			phase = 'looked';
			found = answer.products;
		} else {
			phase = 'searched';
			failed =
				answer?.error || 'Det gick inte att leta hos Coop. Kontrollera nätet och försök igen.';
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		look();
	}

	let status = $derived.by(() => {
		if (phase === 'searching' || phase === 'looking' || failed || found.length) return '';
		if (phase === 'looked') return 'Coop har inget som heter så.';
		return query.trim()
			? 'Inget bland varorna appen har hämtat.'
			: 'Inga förslag. Sök på något annat ord.';
	});
	/** The product Coop's page no longer shows, whose price is as last seen, unless it is found elsewhere. */
	let unseen = $derived(
		choice?.isUnseen && !found.some((p) => p.ean === choice.product?.ean)
			? choice.product?.ean
			: undefined
	);

	function pick() {
		if (!shown || marked === undefined) return;
		// As it was found, when it was, since the one marked may have an older price.
		const product = found.find((p) => p.ean === marked?.ean) ?? marked;
		onpick(shown, product, !!product && product.ean === unseen);
	}
	let canLook = $derived(phase === 'searched' && !!query.trim());
</script>

{#snippet lookButton()}
	<button type="button" class="kh-btn kh-btn--secondary look" onclick={look}>Leta hos Coop</button>
{/snippet}

<Sheet
	open={!!item}
	title={shown ? [shown.text, shown.amount].filter(Boolean).join(', ') : ''}
	full
	{onclose}
>
	<!-- Focused first, so that the keyboard does not cover the products. -->
	<!-- svelte-ignore a11y_autofocus -->
	<p class="kh-sheet__subtitle" tabindex="-1" autofocus>
		{reason ? `${reason}. Vilket menar ni?` : 'Vilken vara menar ni?'}
	</p>
	<label class="kh-field">
		<input
			class="kh-field__input"
			type="search"
			autocomplete="off"
			enterkeyhint="search"
			placeholder=" "
			bind:this={field}
			bind:value={query}
			{oninput}
			{onkeydown}
		/>
		<span class="kh-field__label">Sök bland Coops varor</span>
		<Icon name="search" />
	</label>
	{#if failed}
		<p class="error-text" role="alert">{failed}</p>
	{:else if status}
		<p class="note" role="status">{status}</p>
	{/if}
	{#if phase === 'looking'}
		<div class="banner looking" role="status">
			<kh-dots bouncing></kh-dots>
			<span>Letar hos Coop …</span>
		</div>
	{/if}
	{#if canLook && !found.length}{@render lookButton()}{/if}
	<ul class="kh-card">
		{#each listed as product (product.ean)}
			<li>
				<label>
					<input
						type="radio"
						name="product"
						checked={marked?.ean === product.ean}
						onchange={() => (marked = product)}
					/>
					<CoopPicture {product} />
					<span class="kh-row__text">
						<span class="kh-row__title">{product.name}</span>
						<span class="kh-row__subtitle">
							{detail(product)}<b>{product.price}</b>{product.ean === unseen
								? ', gammalt pris'
								: ''}
						</span>
						<CoopOffer {product} />
					</span>
				</label>
				<CoopLink {product} />
			</li>
		{/each}
		<li>
			<label>
				<input
					type="radio"
					name="product"
					checked={marked === null}
					onchange={() => (marked = null)}
				/>
				<span class="kh-row__text">
					<span class="kh-row__title">Ingen vara</span>
					<span class="kh-row__subtitle">Skicka raden utan nummer och pris</span>
				</span>
			</label>
		</li>
	</ul>
	{#if canLook && found.length}{@render lookButton()}{/if}
	<div class="kh-sheet__footer">
		<button
			type="button"
			class="kh-btn kh-btn--primary kh-btn--block"
			disabled={marked === undefined}
			onclick={pick}
		>
			Välj
		</button>
	</div>
</Sheet>

<style>
	p[tabindex] {
		outline: none;
	}

	ul {
		/* Hiding what overflows its corners lets it shrink, and then the sheet has nothing to scroll. */
		flex: none;
		margin: var(--kh-space-m) 0 0;
		padding: 0;
		gap: 0;
		list-style: none;
		overflow: hidden;
	}

	li {
		display: flex;
		align-items: center;
		background: var(--kh-row-tint);
	}

	li + li {
		border-top: 1px solid var(--kh-outline-variant);
	}

	label:has([type='radio']) {
		flex: 1;
		min-width: 0;
		min-height: 62px;
		padding: var(--kh-space-xs) 0 var(--kh-space-xs) var(--kh-space-l);
		display: flex;
		align-items: center;
		gap: var(--kh-space-m);
		cursor: pointer;
	}

	[type='radio'] {
		flex: none;
		inline-size: 1.375rem;
		block-size: 1.375rem;
		margin: 0;
		accent-color: var(--kh-primary);
	}

	.kh-row__text {
		overflow-wrap: anywhere;
	}

	.look {
		align-self: flex-start;
		margin-top: var(--kh-space-m);
	}

	.looking {
		margin-top: var(--kh-space-m);
	}

	b {
		font-weight: inherit;
		color: var(--kh-on-surface);
		white-space: nowrap;
	}
</style>
