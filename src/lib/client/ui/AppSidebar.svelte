<script lang="ts">
	import { page } from '$app/state';
	import type { VaultStatus } from '$lib/shared/contracts';

	let { vaultStatus }: { vaultStatus?: VaultStatus | null } = $props();

	const pathname = $derived(page.url.pathname);
</script>

<aside class="sidebar" aria-label="Primary navigation">
	<a class="brand" href="/">Language<br />Notebook</a>
	<nav>
		<a class:active={pathname === '/'} href="/">Dashboard</a>
		<a class:active={pathname === '/languages' || pathname.startsWith('/languages/')} href="/languages">Languages</a>
		<a class:active={pathname === '/calendar'} href="/calendar">Calendar</a>
		<a class:active={pathname === '/settings'} href="/settings">Settings</a>
	</nav>
	<p class="sidebar-note">
		Your notes stay yours.<br />
		{#if vaultStatus?.isAccessible}
			Vault connected ({vaultStatus.documentCount} docs)
		{:else if vaultStatus?.isConfigured}
			Vault path inaccessible
		{:else}
			Vault not connected yet
		{/if}
	</p>
</aside>
