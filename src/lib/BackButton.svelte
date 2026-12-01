<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';
	import { goBack } from './subview.ts';

	// The arrow in the top bar of Inställningar and Om: back in the history when the view before was
	// in the app, otherwise Veckan, without a new step in the history. The link is there for what
	// opens it without scripts.
	function back(event: MouseEvent) {
		event.preventDefault();
		goBack(history, () => goto(resolve('/'), { replaceState: true }));
	}
</script>

<a class="kh-icon-btn kh-icon-btn--tonal" href={resolve('/')} aria-label="Tillbaka" onclick={back}>
	<Icon name="back" />
</a>
