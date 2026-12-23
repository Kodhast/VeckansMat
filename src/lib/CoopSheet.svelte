<script lang="ts">
	import { resolve } from '$app/paths';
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
		onpick: (item: Item, product: CoopProduct | null) => void;
		onclose: () => void;
	} = $props();

	// The sheet keeps the last item while it closes, so that its text does not go blank first.
	let shown = $state<Item | null>(null);
	let reason = $state('');
	let query = $state('');
	let found = $state<CoopProduct[]>([]);
	let searching = $state(false);
	let failed = $state(false);
	/** The product marked; null is none, and undefined nothing yet. */
	let marked = $state<CoopProduct | null>();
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
	let products = $derived(marked ? [marked, ...found.filter((p) => p.ean !== marked?.ean)] : found);
	// In the order they came, so that marking one moves nothing.
	let listed = $derived(found.some((p) => p.ean === marked?.ean) ? found : products);

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(search, 300);
	}

	async function search() {
		clearTimeout(timer);
		if (!shown) return;
		const asked = ++latest;
		searching = true;
		failed = false;
		const query_ = new URLSearchParams({ vara: itemKey(shown.text), q: query.trim() });
		const answer = await fetch(`${resolve('/handla/coop/varor')}?${query_}`)
			.then((response) => (response.ok ? (response.json() as Promise<CoopProduct[]>) : null))
			.catch(() => null);
		if (asked !== latest) return;
		searching = false;
		failed = !answer;
		found = answer ?? [];
	}
</script>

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
			bind:value={query}
			{oninput}
		/>
		<span class="kh-field__label">Sök bland Coops varor</span>
		<Icon name="search" />
	</label>
	{#if failed}
		<p class="error-text" role="alert">Det gick inte att söka. Försök igen.</p>
	{:else if !found.length && !searching}
		<p class="note" role="status">
			{query.trim()
				? 'Inget på de avdelningar hos Coop som appen har läst.'
				: 'Inga förslag. Sök på något annat ord.'}
		</p>
	{/if}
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
							{#each [product.brand, product.size].filter(Boolean) as part (part)}{part} ·
							{/each}
							<b>{product.price}</b>
						</span>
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
	<div class="choose">
		<button
			type="button"
			class="kh-btn kh-btn--primary kh-btn--block"
			disabled={marked === undefined}
			onclick={() => shown && marked !== undefined && onpick(shown, marked)}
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

	b {
		font-weight: inherit;
		color: var(--kh-on-surface);
		white-space: nowrap;
	}

	/* The main action stays at the thumb while the products scroll behind it. */
	.choose {
		position: sticky;
		bottom: 0;
		padding-block: var(--kh-space-m);
		background: inherit;
	}
</style>
