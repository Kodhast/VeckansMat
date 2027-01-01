<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { hold, postAction, putAway } from '#lib/actions.ts';
	import BackButton from '#lib/BackButton.svelte';
	import CoopLink from '#lib/CoopLink.svelte';
	import CoopOffer from '#lib/CoopOffer.svelte';
	import CoopPicture from '#lib/CoopPicture.svelte';
	import CoopSheet from '#lib/CoopSheet.svelte';
	import {
		byItem,
		groupOf,
		GROUPS,
		itemKey,
		productText,
		type ChooseStep,
		type CoopChoice,
		type CoopProduct
	} from '#lib/coop.ts';
	import { goBack } from '#lib/subview.ts';
	import type { PageProps } from './$types';

	// The product at Coop for every item left to buy (#266): Claude suggests, and the household
	// looks at what it was unsure of. What is chosen is remembered to the next list.
	let { data }: PageProps = $props();
	type Item = PageProps['data']['items'][number];

	let chosen = $derived(data.choices);
	// Chosen here, shown before it is saved.
	let own = $state<Record<string, CoopChoice>>({});
	// The latest of them that was saved, which one that could not be saved goes back to.
	const ownSaved: Record<string, CoopChoice> = {};
	let choices = $derived(new Map([...byItem(chosen), ...Object.entries(own)]));
	let groups = $derived(
		GROUPS.map((group) => ({
			...group,
			items: data.items.filter((item) => groupOf(choices.get(itemKey(item.text))) === group.key)
		})).filter((group) => group.items.length)
	);

	let progress = $state<string | null>(null);
	let failed = $state<string | null>(null);
	let left = new AbortController();

	/** Asks for one step after another until every item has its product. */
	async function choose() {
		if (progress || !data.hasStore || !data.items.length) return;
		failed = null;
		progress = 'Letar efter varorna …';
		// So that a fault can never have the phone ask for ever.
		for (let step = 0; step < 60; step++) {
			const savedBefore = Object.entries(ownSaved);
			const answer = await nextStep();
			if (left.signal.aborted) return;
			if ('error' in answer) {
				failed = answer.error;
				break;
			}
			chosen = answer.choices;
			// The answer has these, and knows if the product has gone from Coop's page since.
			for (const [key, choice] of savedBefore) {
				if (own[key] === choice) delete own[key];
				if (ownSaved[key] === choice) delete ownSaved[key];
			}
			if (answer.step === 'done') break;
			progress = answer.left
				? `Läser Coops avdelningar, ${answer.left} kvar …`
				: 'Claude väljer varor …';
		}
		progress = null;
	}

	async function nextStep(): Promise<(ChooseStep & { choices: CoopChoice[] }) | { error: string }> {
		const body = new FormData();
		body.append('weekStart', data.weekStart);
		try {
			const response = await fetch(resolve('/handla/coop/valj'), {
				method: 'POST',
				body,
				signal: left.signal
			});
			const answer = (await response.json()) as Awaited<ReturnType<typeof nextStep>>;
			if (response.ok || 'error' in answer) return answer;
			return { error: 'Något gick fel när varorna skulle väljas. Försök igen om en stund.' };
		} catch {
			return { error: 'Det gick inte att välja varor. Kontrollera nätet och försök igen.' };
		}
	}

	onMount(() => {
		choose();
		return () => left.abort();
	});

	let editing = $state<Item | null>(null);
	let notSaved = $state<string | null>(null);

	// The review reads the choices, so it is not gone to until they are saved, and not at all when
	// one was not. Going back once more leaves without waiting.
	let saving: Promise<boolean>[] = [];
	let leaving = $state(false);
	beforeNavigate(async (navigation) => {
		if (navigation.willUnload || !saving.length) return;
		if (leaving) {
			leaving = false;
			return;
		}
		navigation.cancel();
		leaving = true;
		const saved = await Promise.all(saving);
		if (!leaving) return;
		leaving = false;
		if (!saved.every(Boolean)) return;
		if (navigation.type === 'popstate') history.go(navigation.delta);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- a view already resolved
		else if (navigation.to) goto(navigation.to.url, { replace: true });
	});

	async function pick(item: { text: string }, product: CoopProduct | null, isUnseen: boolean) {
		const saved = save(item, product, isUnseen);
		saving.push(saved);
		await saved;
		saving = saving.filter((other) => other !== saved);
	}

	/**
	 * Saves the choice after those made before it, or the one that came last to the server would
	 * count. Answers whether it was saved, or was replaced by a later one, which answers for itself.
	 */
	async function save(
		item: { text: string },
		product: CoopProduct | null,
		isUnseen: boolean
	): Promise<boolean> {
		editing = null;
		notSaved = null;
		const key = itemKey(item.text);
		own[key] = {
			item: key,
			product,
			reason: '',
			byHand: true,
			isNew: true,
			isOld: false,
			isUnseen
		};
		const mine = own[key];
		const fields = {
			weekStart: data.weekStart,
			item: key,
			ean: product?.ean ?? '',
			unseen: String(isUnseen)
		};
		// When the app is put away all are sent at once, or those still waiting could be lost.
		const before = Promise.race([Promise.all(saving), putAway()]);
		const result = await hold(
			before.then(() => postAction('pick', fields, resolve('/handla/coop')))
		);
		if (result?.type === 'success') {
			ownSaved[key] = mine;
			return true;
		}
		if (own[key] !== mine) return true;
		if (ownSaved[key]) own[key] = ownSaved[key];
		else delete own[key];
		notSaved =
			result?.type === 'failure'
				? String(result.data?.error)
				: 'Det gick inte att spara. Kontrollera nätet och försök igen.';
		return false;
	}

	let review = $derived(`${resolve('/handla/genomgang')}?vecka=${data.weekStart}`);
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
	const done = () => goBack(history, () => goto(review, { replace: true }));
</script>

<svelte:head>
	<title>Varor hos Coop – Veckans mat</title>
</svelte:head>

<header class="kh-topbar">
	<BackButton home={review} />
	<h1 class="kh-topbar__title"><kh-dots></kh-dots><span>Varor hos Coop</span></h1>
</header>

<main class="page">
	{#if !data.hasStore}
		<p class="banner">
			Skriv in ert postnummer först, så att varorna och priserna blir från rätt butik.
			<a href={resolve('/installningar')}>Till Inställningar, Textlistan</a>
		</p>
	{:else}
		<p class="hint" role="status">
			{leaving ? 'Sparar …' : 'Tryck på en rad för att byta vara. Valen minns till nästa lista.'}
		</p>
	{/if}
	{#if progress}
		<div class="banner" role="status">
			<kh-dots bouncing></kh-dots>
			<span>{progress}</span>
		</div>
	{/if}
	{#if failed}
		<div class="error failed" role="alert">
			<span>{failed} Listan går att skicka ändå.</span>
			<button type="button" class="kh-btn kh-btn--secondary kh-btn--compact" onclick={choose}>
				Försök igen
			</button>
		</div>
	{/if}
	{#if notSaved}<p class="error" role="alert">{notSaved}</p>{/if}

	{#each groups as group (group.key)}
		<h2 class={group.key}><span>{group.title}</span><span>{group.items.length}</span></h2>
		<ul class="kh-card" aria-label={group.title}>
			{#each group.items as item (item.text)}
				{const choice = $derived(choices.get(itemKey(item.text)))}
				{const product = $derived(choice?.product ?? null)}
				<li>
					<button type="button" aria-label="Byt vara: {item.text}" onclick={() => (editing = item)}>
						<CoopPicture {product} />
						<span class="kh-row__text">
							<span class="kh-row__title">
								{item.text} <span class="amount">{item.amount}</span>
							</span>
							<span class="kh-row__subtitle">
								{#if product}
									{productText(product)} · <b>{product.price}</b>{choice?.isUnseen
										? ', gammalt pris'
										: ''}
								{:else if choice?.byHand}
									Skickas utan nummer och pris
								{:else}
									Välj vara själv
								{/if}
							</span>
							{#if product}<CoopOffer {product} />{/if}
							{#if choice?.reason}<span class="reason">{choice.reason}</span>{/if}
						</span>
					</button>
					{#if product}<CoopLink {product} />{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="hint">Inget är kvar att köpa.</p>
	{/each}
</main>

<div class="done">
	<button type="button" class="kh-btn kh-btn--primary kh-btn--block" onclick={done}>Klar</button>
</div>

<CoopSheet
	item={editing}
	choice={editing ? choices.get(itemKey(editing.text)) : undefined}
	onpick={pick}
	onclose={() => (editing = null)}
/>

<style>
	h2 {
		margin: var(--kh-space-xs) var(--kh-space-xs) 0;
		display: flex;
		justify-content: space-between;
		font: var(--kh-type-item-subtitle);
		font-weight: 600;
		color: var(--kh-on-surface-variant);
	}

	/* The count stands at the other end, so the dots would only crowd the line. */
	h2::before {
		display: none !important;
	}

	h2.check,
	.reason {
		color: light-dark(#8a3d00, #ffb68a);
	}

	h2.none {
		color: var(--kh-error);
	}

	h2.new {
		color: light-dark(#2f5a1c, #a9d68f);
	}

	ul {
		margin: 0;
		padding: 0;
		gap: 0;
		list-style: none;
		overflow: hidden;
	}

	li {
		background: var(--kh-row-tint);
		display: flex;
		align-items: center;
	}

	li + li {
		border-top: 1px solid var(--kh-outline-variant);
	}

	li button {
		flex: 1;
		min-width: 0;
		padding: 7px 0 7px var(--kh-space-m);
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		display: flex;
		align-items: center;
		gap: var(--kh-space-m);
		cursor: pointer;
	}

	li button:focus-visible {
		outline: 2px solid var(--kh-primary);
		outline-offset: -2px;
		border-radius: var(--kh-radius-row);
	}

	.kh-row__text {
		overflow-wrap: anywhere;
	}

	.amount {
		font-weight: 400;
		color: var(--kh-on-surface-variant);
	}

	b {
		font-weight: inherit;
		color: var(--kh-on-surface);
		white-space: nowrap;
	}

	.reason {
		font: var(--kh-type-item-subtitle);
		font-weight: 600;
	}

	.failed {
		display: flex;
		align-items: center;
		gap: var(--kh-space-m);
	}

	.failed {
		flex-wrap: wrap;
		justify-content: space-between;
	}

	/* The view's one main action stays at the thumb while the list scrolls behind it. */
	.done {
		position: sticky;
		bottom: 0;
		z-index: 1;
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--kh-space-m) var(--kh-space-l)
			calc(var(--kh-space-l) + env(safe-area-inset-bottom));
		background: var(--app-page);
	}
</style>
