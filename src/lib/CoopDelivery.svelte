<script lang="ts">
	import { postAction } from './actions.ts';
	import { postcodeText, readPostcode } from './coop.ts';
	import Sheet from './Sheet.svelte';

	// The postcode Coop delivers to, which decides the store and so the products and prices (#266).
	type Delivery = { postcode: string; storeName: string } | null;
	let { saved }: { saved: Delivery } = $props();

	let delivery = $derived(saved);
	let open = $state(false);
	let draft = $state('');
	let asking = $state(false);
	let failed = $state<string | null>(null);

	function edit() {
		draft = delivery ? postcodeText(delivery.postcode) : '';
		failed = null;
		open = true;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const postcode = readPostcode(draft);
		if (!postcode) {
			failed = 'Skriv postnumret med fem siffror.';
			return;
		}
		asking = true;
		failed = null;
		const result = await postAction('postcode', { postcode });
		asking = false;
		if (result?.type === 'success') {
			delivery = result.data?.delivery as Delivery;
			open = false;
		} else {
			failed =
				result?.type === 'failure'
					? String(result.data?.error)
					: 'Det gick inte att spara. Kontrollera nätet och försök igen.';
		}
	}
</script>

<section class="kh-card delivery" aria-label="Coops hemleverans">
	<span class="kh-row__text">
		<span class="kh-row__title">Coops hemleverans</span>
		<span class="kh-row__subtitle">
			{#if delivery}
				Postnummer {postcodeText(delivery.postcode)}, från {delivery.storeName}
			{:else}
				Postnumret avgör varor och priser
			{/if}
		</span>
	</span>
	<button type="button" class="kh-btn kh-btn--text" onclick={edit}>
		{delivery ? 'Ändra' : 'Skriv in'}
	</button>
</section>

<Sheet {open} title="Coops hemleverans" onclose={() => (open = false)}>
	<p class="kh-sheet__subtitle">Postnumret avgör vilken butik varorna och priserna kommer från.</p>
	<form id="postcode-form" onsubmit={save}>
		<label class="kh-field">
			<input
				class="kh-field__input"
				bind:value={draft}
				placeholder=" "
				inputmode="numeric"
				autocomplete="postal-code"
				enterkeyhint="done"
				maxlength="6"
				required
			/>
			<span class="kh-field__label">Postnummer</span>
		</label>
	</form>
	{#if failed}<p class="error-text" role="alert">{failed}</p>{/if}
	{#if asking}<p class="note" role="status">Frågar Coop. Det tar några sekunder.</p>{/if}
	<div class="kh-sheet__footer">
		<button
			type="submit"
			form="postcode-form"
			class="kh-btn kh-btn--primary save"
			disabled={asking}
		>
			Spara
		</button>
	</div>
</Sheet>

<style>
	.delivery {
		flex-direction: row;
		align-items: center;
	}

	.delivery .kh-row__text {
		flex: 1;
		min-width: 0;
	}

	.save {
		margin-inline-start: auto;
	}
</style>
