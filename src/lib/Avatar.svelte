<script lang="ts">
	import { currentAccount } from './savedAccount.svelte.ts';

	// The logged-in account as in web-ui's kh-avatar (android-ui's AccountAvatar): two initials on
	// primaryContainer ("Anna Berg" is AB, "Mats" is M) with its Google picture on top. Larger than
	// the one in the header, for the account card in Inställningar.
	let account = $derived(currentAccount());
	let src = $derived(
		account?.picture ? `/konto/bild?v=${encodeURIComponent(account.picture)}` : null
	);
	let letters = $derived(initials(account?.name || account?.email || ''));
	// A picture that does not load gives way to the letters, until there is a new one.
	let failed = $state<string | null>(null);

	/** The first letter of the first and of the last word, as web-ui's account menu. */
	function initials(name: string): string {
		const words = name
			.trim()
			.split(/\s+/)
			.filter((word) => /\p{L}/u.test(word));
		return (words.length > 1 ? [words[0], words.at(-1)!] : words.slice(0, 1))
			.map((word) => word.match(/\p{L}/u)![0].toUpperCase())
			.join('');
	}
</script>

<span class="kh-avatar">
	<span class="kh-avatar__circle" aria-hidden="true">
		{letters}
		{#if src && failed !== src}
			<img {src} alt="" referrerpolicy="no-referrer" onerror={() => (failed = src)} />
		{/if}
	</span>
</span>

<style>
	.kh-avatar,
	.kh-avatar__circle {
		inline-size: 4.5rem;
		block-size: 4.5rem;
	}

	.kh-avatar__circle {
		font-size: 1.75rem;
	}
</style>
