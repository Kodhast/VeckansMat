<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';
	import { goBack } from './subview.ts';

	// The arrow in the top bar of Inställningar and Om: back in the history when the view before was
	// in the app, otherwise `home` (Veckan), without a new step in the history. The link is there for
	// what opens it without scripts.
	let { home = resolve('/') }: { home?: string } = $props();
	function back(event: MouseEvent) {
		event.preventDefault();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the view resolves it
		goBack(history, () => goto(home, { replaceState: true }));
	}
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the view resolves it -->
<a class="kh-icon-btn kh-icon-btn--tonal" href={home} aria-label="Tillbaka" onclick={back}>
	<Icon name="back" />
</a>
