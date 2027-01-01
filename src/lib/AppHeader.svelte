<script lang="ts">
	import { version } from '$app/env';
	import { resolve } from '$app/paths';
	import { appUpdate } from './appUpdate.svelte.ts';
	import { currentAccount } from './savedAccount.svelte.ts';

	// The header of a main view (android-ui's AppHeader through web-ui's kh-header): the app's icon,
	// name and version, the account at the right, the view's title with Kodhäst's dots, and a line
	// under it. It shrinks as the page scrolls.
	let {
		title,
		subtitle,
		busy = false
	}: {
		title: string;
		subtitle?: string;
		/** The dots bounce while the view is fetching. */
		busy?: boolean;
	} = $props();

	// The account and its menu are web-ui's <kh-account-menu> (android-ui's AccountMenuAvatar, #102):
	// the avatar, the menu under it, the question before Logga ut and the check for a new version.
	// Logged in only when Access has given an account; Access itself logs out, so Logga ut leaves
	// the app in full (no route matches, so SvelteKit does a native navigation).
	let account = $derived(currentAccount());
	let photo = $derived(
		account?.picture ? `/konto/bild?v=${encodeURIComponent(account.picture)}` : undefined
	);

	// The dot on the avatar: logged in and online green, without a connection a grey hollow ring.
	// Online is the browser's own notion.
	let online = $state(true);
	$effect(() => {
		const update = () => (online = navigator.onLine);
		update();
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

	// `online` is set by hand: Svelte reads an attribute that starts with "on" as an event handler.
	// Only a logged-in account has the dot: "true" or "false".
	const dot = (element: HTMLElement) => {
		if (account) element.setAttribute('online', String(online));
		else element.removeAttribute('online');
	};
</script>

<kh-header>
	<img class="kh-header__icon" src="/icon-192.png" alt="" />
	<span class="kh-header__name">Veckans mat</span>
	<span class="kh-header__version">{version}</span>
	<div class="kh-header__trailing">
		<kh-account-menu
			app="Veckans mat"
			name={account?.name || undefined}
			email={account?.email}
			{photo}
			settings-href={resolve('/installningar')}
			about-href={resolve('/om')}
			sign-out-href="/cdn-cgi/access/logout"
			{version}
			version-url="/version.json"
			update={appUpdate.version ?? undefined}
			{@attach dot}
		></kh-account-menu>
	</div>
	<h1 class="kh-header__title">
		<kh-dots bouncing={busy || undefined}></kh-dots><span>{title}</span>
	</h1>
	{#if subtitle}<p class="kh-header__subtitle">{subtitle}</p>{/if}
</kh-header>
