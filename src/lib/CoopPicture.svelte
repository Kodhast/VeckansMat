<script lang="ts">
	import Icon from './Icon.svelte';
	import { thumbnail, type CoopProduct } from './coop.ts';

	// A product's picture from Coop, or an icon where there is none or it does not load.
	let { product }: { product: CoopProduct | null } = $props();

	let src = $derived(product && thumbnail(product.image));
	let broken = $state<string | null>(null);
</script>

<span class={['picture', !product && 'none']}>
	{#if src && src !== broken}
		<img {src} alt="" width="48" height="48" loading="lazy" onerror={() => (broken = src)} />
	{:else}
		<Icon name={product ? 'image' : 'add'} />
	{/if}
</span>

<style>
	/* White in both themes, as the pictures are on white. */
	.picture {
		flex: none;
		inline-size: 48px;
		block-size: 48px;
		box-sizing: border-box;
		border: 1px solid var(--kh-outline-variant);
		border-radius: 0.75rem;
		background: #fff;
		color: #6b6457;
		display: grid;
		place-items: center;
		overflow: hidden;
	}

	.none {
		border: 2px dashed var(--kh-outline);
		background: transparent;
		color: var(--kh-on-surface-variant);
	}

	img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
	}

	.picture :global(svg) {
		width: 1.25rem;
	}
</style>
