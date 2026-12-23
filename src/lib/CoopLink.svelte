<script lang="ts">
	import Icon from './Icon.svelte';
	import { productText, productUrl, type CoopProduct } from './coop.ts';

	// Opens the product at Coop, outside the app, so the list stays where it is.
	let { product }: { product: CoopProduct } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- Coop's page, not the app's -->
<a
	class="kh-icon-btn"
	href={productUrl(product.ean)}
	target="_blank"
	rel="external noreferrer"
	aria-label="Visa {productText(product)} hos Coop"
>
	<Icon name="external" />
</a>

<style>
	a {
		flex: none;
		color: var(--kh-primary);
	}

	a :global(svg) {
		width: 1.25rem;
	}
</style>
