<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating } from '$app/state';
	import Icon from './Icon.svelte';
	import { leaveForm } from './subview.ts';

	// The top of a form that is a view of its own (web-ui's kh-topbar): a button that leaves it, its
	// title, and Spara. It stays on top while the form scrolls. With `stepBack` the button goes back
	// in the history, as the back arrow does, so that the arrow never leads into the form again. It
	// loads nothing ahead then, since what is loaded could be older than a save that follows.
	let {
		title,
		back,
		backLabel = 'Avbryt',
		save = true,
		stepBack = false
	}: {
		title: string;
		back: string;
		backLabel?: string;
		save?: boolean;
		stepBack?: boolean;
	} = $props();

	function leave(event: MouseEvent) {
		if (!stepBack) return;
		event.preventDefault();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the views resolve it
		leaveForm(history, () => goto(back, { replaceState: true }), navigating.complete);
	}
</script>

<header class="kh-topbar">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the views resolve it -->
	<a
		class="kh-icon-btn kh-icon-btn--tonal"
		href={back}
		aria-label={backLabel}
		data-sveltekit-preload-data={stepBack ? 'off' : undefined}
		onclick={leave}
	>
		<Icon name="close" />
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<h1 class="kh-topbar__title"><kh-dots></kh-dots><span>{title}</span></h1>
	{#if save}
		<div class="kh-topbar__actions">
			<button class="kh-btn kh-btn--primary kh-btn--compact">Spara</button>
		</div>
	{/if}
</header>

<style>
	/* The form's own margin is outside the bar. */
	.kh-topbar {
		margin-inline: -1rem;
	}
</style>
