<script lang="ts">
	import Icon from './Icon.svelte';
	import { currentOffer, type CoopProduct } from './coop.ts';

	// What Coop offers the product for now, beside its price (#279). Nothing without an offer.
	let { product }: { product: CoopProduct } = $props();
	let offer = $derived(currentOffer(product.offers));
</script>

{#if offer}
	<span class={['offer', offer.isStanding && 'standing']}>
		{#if !offer.isStanding}<Icon name="tag" />{/if}{offer.text}
	</span>
{/if}

<style>
	.offer {
		align-self: flex-start;
		margin-top: 0.25rem;
		padding: 0.125rem 0.5625rem;
		border: 1px solid transparent;
		border-radius: 0.625rem;
		background: var(--kh-primary-container);
		color: var(--kh-on-primary-container);
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.125rem;
		display: flex;
		align-items: center;
		gap: 0.3125rem;
	}

	/* A price for several that always holds is no news. */
	.standing {
		border-color: var(--kh-outline-variant);
		background: none;
		color: var(--kh-on-surface-variant);
	}

	.offer :global(svg) {
		width: 0.8125rem;
		height: 0.8125rem;
		flex: none;
	}
</style>
