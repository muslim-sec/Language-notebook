<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import '../app.css';
	import { SETTINGS_CONTEXT_KEY, SettingsState } from '$lib/client/state/SettingsState.svelte';
	import CommandPalette from '$lib/client/ui/CommandPalette.svelte';
	import type { LayoutData } from './$types';
	import type { Snippet } from 'svelte';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const settingsState = new SettingsState(untrack(() => data.settings));
	setContext(SETTINGS_CONTEXT_KEY, settingsState);

	$effect(() => {
		settingsState.hydrate(data.settings);
	});

	$effect(() => {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		const current = settingsState.current;
		root.dataset.theme = current.theme;
		root.dataset.accent = current.accent;
		root.dataset.globalFont = current.globalFont;
		root.dataset.handwriting = current.decorativeHandwriting ? 'virgil' : 'none';
		root.dataset.ruledPaper = current.ruledPaper ? 'true' : 'false';
		root.style.setProperty('--app-font-size', `${current.fontSizePx}px`);
		root.style.setProperty('--arabic-font-size', `${current.arabicFontSizePx}px`);
	});
</script>

<svelte:head>
	<title>Language Notebook</title>
	<meta name="description" content="A private, local-first workspace for language study." />
</svelte:head>

<div
	class="app-root"
	data-theme={settingsState.current.theme}
	data-accent={settingsState.current.accent}
	data-global-font={settingsState.current.globalFont}
	data-handwriting={settingsState.current.decorativeHandwriting ? 'virgil' : 'none'}
	data-ruled-paper={settingsState.current.ruledPaper ? 'true' : 'false'}
	style={`--app-font-size: ${settingsState.current.fontSizePx}px; --arabic-font-size: ${settingsState.current.arabicFontSizePx}px;`}
>
	{@render children()}
	<CommandPalette />
</div>
