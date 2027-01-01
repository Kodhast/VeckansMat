<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate, goto, onNavigate, preloadData } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { sendIdentity } from '#lib/account.ts';
	import { showSaved } from '#lib/savedAccount.svelte.ts';
	import { isSaving } from '#lib/actions.ts';
	import { loadAgain } from '#lib/connection.ts';
	import '@kodhast/web-ui/tokens.css';
	import '@kodhast/web-ui/kh.css';
	import '#lib/tema.css';
	import '#lib/app.css';
	import { appUpdate, listenForUpdate } from '#lib/appUpdate.svelte.ts';
	import favicon from '#lib/assets/favicon.svg';
	import Icon from '#lib/Icon.svelte';
	import Snackbar from '#lib/Snackbar.svelte';
	import { noteArrival, noteLeaving, noteStayed, transitionType } from '#lib/subview.ts';
	import { neighbour, swipeNav, type Direction } from '#lib/swipe.ts';
	import { provideFabRequests } from '#lib/fabMenu.ts';
	import { swedishToday } from '#lib/weeks.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The main views, as tabs in the toolbar at the bottom. A dish and its form have a back button
	// instead.
	const destinations = [
		{ href: '/', label: 'Veckan', icon: 'week' },
		{ href: '/handla', label: 'Handla', icon: 'shop' },
		{ href: '/ratter', label: 'Rätter', icon: 'dishes' },
		{ href: '/veckor', label: 'Veckor', icon: 'history' }
	] as const;

	let showNav = $derived(destinations.some((d) => d.href === page.url.pathname));

	// The main button is the same FAB menu on every tab (Kodhast/android-ui#144).
	const request = provideFabRequests();

	// A swipe sideways goes to the view next to this one in the menu.
	const paths = destinations.map((d) => d.href);
	const swipe = swipeNav(
		(direction: Direction) => neighbour(paths, page.url.pathname, direction),
		async (path) => {
			await goto(resolve(path));
			// Stopped, as without a connection: the view slides back where it came from.
			if (page.url.pathname !== resolve(path)) throw new Error('The view did not change');
		},
		// Only ahead of time; the view loads again when it is gone to.
		(path) => void preloadData(resolve(path)).catch(() => {})
	);

	// The name and Google picture are fetched once a week, after the page has loaded, and shown
	// once saved, without the page's data loading again.
	onMount(() => {
		if (page.data.account?.refresh) {
			sendIdentity().then((saved) => {
				if (saved) showSaved(saved);
			});
		}
	});

	// web-ui's elements touch `customElements`, which only exists in the browser, so they are
	// registered after hydration instead of during SSR. `data-ready` tells the tests that the
	// components are there.
	onMount(() => {
		import('@kodhast/web-ui/kh.js').then(() => (document.documentElement.dataset.ready = ''));
	});

	// web-ui's account menu asks version.json and announces a newer version (`kh-update`), once per
	// version; the snackbar and the row in Om read it from appUpdate.
	onMount(listenForUpdate);

	// Without a connection a view that is gone to, or a form that is sent, would leave the browser's
	// own offline page or an error in place of what is written (#302). They are stopped instead, and
	// a notice says why. Each one is a new notice, so it shows its full time.
	let stopped = $state(0);
	beforeNavigate(({ willUnload, cancel }) => {
		if (willUnload || navigator.onLine) return;
		cancel();
		noteStayed();
		stopped++;
	});
	function stopForm(event: SubmitEvent) {
		const form = event.target as HTMLFormElement;
		// A form that closes its dialog sends nothing.
		if (form.method !== 'post' || navigator.onLine) return;
		event.preventDefault();
		event.stopPropagation();
		stopped++;
	}

	// After a release, the next navigation loads the new version in full instead
	// of mixing old and new code in a tab that stayed open. Om is the exception: it is where the row
	// with Ladda om is, so it opens in place and says what is new.
	// Nor while something is being saved, which a full load could come before.
	beforeNavigate(({ willUnload, to }) => {
		if (isSaving() || !navigator.onLine) return;
		if (appUpdate.version && !willUnload && to?.url && to.url.pathname !== resolve('/om')) {
			location.href = to.url.href;
		}
	});

	// Inställningar and Om slide in over the main views and out again, as in the other Kodhäst apps.
	// Every other move changes the view at once, as does a browser without view transitions.
	onNavigate((navigation) => {
		const type = transitionType(navigation.from?.url.pathname, navigation.to?.url.pathname);
		if (!type || !document.startViewTransition) return;
		return new Promise<void>((done) => {
			document.startViewTransition({
				update: async () => {
					done();
					await navigation.complete;
				},
				types: [type]
			});
		});
	});

	beforeNavigate(noteLeaving);
	// The back arrow, and what leaves a form, go back in the history only when it leads into the app.
	afterNavigate(noteArrival);

	// A phone keeps the app open for days. When it comes back on another day, the week to show
	// may have changed, so the page loads again before anything is written to the old one.
	let loadedOn = swedishToday();
	function loadIfNewDay() {
		if (document.visibilityState !== 'visible' || swedishToday() === loadedOn) return;
		// A form shows no week, and would lose what is written in it. The view after it loads anew.
		if (document.querySelector('.form-page')) return;
		loadedOn = swedishToday();
		loadAgain();
	}
</script>

<svelte:document onvisibilitychange={loadIfNewDay} onsubmitcapture={stopForm} />

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Veckans mat</title>
</svelte:head>

<div class="app kh-app kh-depth">
	<div class={['content', { floating: showNav }]} {@attach showNav && swipe}>
		{@render children()}
	</div>
	{#if showNav}
		<kh-toolbar class="kh-toolbar--fixed kh-toolbar--fab-menu">
			<nav class="kh-toolbar__tabs" aria-label="Huvudmeny">
				{#each destinations as d (d.href)}
					{const current = $derived(d.href === page.url.pathname)}
					<a
						class="kh-toolbar__tab"
						href={resolve(d.href)}
						aria-current={current ? 'page' : undefined}
						aria-label={d.label}
					>
						<Icon name={d.icon} /><span class="kh-toolbar__label">{d.label}</span>
					</a>
				{/each}
			</nav>
			<button
				class="kh-toolbar__action"
				type="button"
				aria-label="Lägg till"
				popovertarget="fab-menu"
			>
				<Icon name="add" />
			</button>
		</kh-toolbar>
		<div class="kh-menu" id="fab-menu" popover>
			<button
				class="kh-menu__item"
				type="button"
				onclick={() => request('add-item', () => goto(resolve('/handla')))}
			>
				<Icon name="shop" />Lägg till en vara
			</button>
			<a class="kh-menu__item" href={resolve('/ratter/ny')}><Icon name="dishes" />Ny rätt</a>
			<button
				class="kh-menu__item"
				type="button"
				onclick={() => request('suggest-week', () => goto(resolve('/')))}
			>
				<Icon name="suggest" />Föreslå veckan
			</button>
		</div>
	{/if}
</div>
{#key stopped}
	{#if stopped}
		<Snackbar
			text="Ingen anslutning. Försök igen när nätet är tillbaka."
			onclose={() => (stopped = 0)}
		/>
	{/if}
{/key}
{#if appUpdate.version}
	<div class="new-version">
		<Snackbar
			text="Ny version {appUpdate.version} finns"
			action="Ladda om"
			duration={0}
			onclose={() => location.reload()}
		/>
	</div>
{/if}

<style>
	/* "Ny version X finns" steps aside while another snackbar, such as Ångra, shows, and comes back
	   after it. */
	:global(body:has(.kh-snackbar-host:not(.new-version *))) .new-version {
		display: none;
	}

	:global(body) {
		margin: 0;
	}

	/* White cards on a warm background (#21, #73). */
	.app {
		/* Fields in a card have a warm fill. */
		--app-fill: color-mix(in srgb, var(--kh-primary) 4%, #f9f8f7);
		--app-card: var(--kh-card);
		--app-card-shadow: 0 1px 2px rgb(60 30 15 / 0.06);
		/* What the view lies on, for what must cover it, such as a header that stays on top. */
		--app-page: var(--kh-background);
		/* The suggestions under a dish being written. */
		--app-surface: #fefefd;

		min-height: 100dvh;
		/* A view swiped out to the side does not make the page scroll sideways. */
		overflow-x: clip;
		display: flex;
		flex-direction: column;
	}

	@media (prefers-color-scheme: dark) {
		.app {
			--app-surface: #131313;
			--app-fill: var(--kh-surface-variant);
			--app-card-shadow: none;
		}
	}

	.content {
		flex-grow: 1;
		display: flow-root;
	}

	/* Room at the end of a view, so its last row can be scrolled up above the toolbar. */
	.content.floating {
		padding-bottom: var(--kh-toolbar-clearance);
	}
</style>
