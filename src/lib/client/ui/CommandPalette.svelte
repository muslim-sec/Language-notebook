<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { searchWorkspace } from '$lib/client/api/search';
	import type { SearchResultItem } from '$lib/shared/contracts';

	let isOpen = $state(false);
	let query = $state('');
	let scope = $state<'all' | 'docs' | 'vocab'>('all');
	let results = $state<SearchResultItem[]>([]);
	let loading = $state(false);
	let activeIndex = $state(0);
	let inputEl = $state<HTMLInputElement | undefined>(undefined);
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;

	export async function openPalette(): Promise<void> {
		isOpen = true;
		activeIndex = 0;
		await tick();
		inputEl?.focus();
		inputEl?.select();
	}

	function closePalette(): void {
		isOpen = false;
	}

	async function runSearch(currentQuery: string, currentScope: 'all' | 'docs' | 'vocab'): Promise<void> {
		const trimmed = currentQuery.trim();
		if (!trimmed) {
			results = [];
			loading = false;
			return;
		}
		loading = true;
		try {
			results = await searchWorkspace(trimmed, { scope: currentScope, limit: 24 });
			activeIndex = 0;
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		const q = query;
		const sc = scope;
		if (!isOpen) return;
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => {
			void runSearch(q, sc);
		}, 140);
		return () => clearTimeout(debounceTimer);
	});

	async function selectResult(item: SearchResultItem): Promise<void> {
		closePalette();
		await goto(item.href);
	}

	function handleGlobalKeydown(event: KeyboardEvent): void {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			if (isOpen) {
				closePalette();
			} else {
				void openPalette();
			}
			return;
		}
		if (!isOpen) return;

		if (event.key === 'Escape') {
			event.preventDefault();
			closePalette();
		} else if (event.key === 'ArrowDown' && results.length > 0) {
			event.preventDefault();
			activeIndex = (activeIndex + 1) % results.length;
		} else if (event.key === 'ArrowUp' && results.length > 0) {
			event.preventDefault();
			activeIndex = (activeIndex - 1 + results.length) % results.length;
		} else if (event.key === 'Enter') {
			const chosen = results[activeIndex];
			if (chosen) {
				event.preventDefault();
				void selectResult(chosen);
			}
		}
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<button
	type="button"
	class="palette-fab"
	aria-label="Open global search (Cmd/Ctrl+K)"
	onclick={() => void openPalette()}
>
	Search <kbd>⌘K</kbd>
</button>

{#if isOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		class="modal-backdrop"
		role="dialog"
		aria-modal="true"
		aria-label="Global search command palette"
		tabindex="-1"
		onclick={(event) => {
			if (event.target === event.currentTarget) closePalette();
		}}
	>
		<div class="palette-card">
			<div class="palette-input-row">
				<input
					bind:this={inputEl}
					type="search"
					dir="auto"
					placeholder="Search grammar lessons, Obsidian notes, Arabic/Russian vocabulary..."
					aria-label="Search Language Notebook"
					bind:value={query}
				/>
				<button type="button" class="text-button" onclick={closePalette}>Esc</button>
			</div>

			<div class="palette-scopes">
				<button
					type="button"
					class="swatch-button"
					class:selected={scope === 'all'}
					onclick={() => (scope = 'all')}
				>
					All
				</button>
				<button
					type="button"
					class="swatch-button"
					class:selected={scope === 'docs'}
					onclick={() => (scope = 'docs')}
				>
					Markdown Vault
				</button>
				<button
					type="button"
					class="swatch-button"
					class:selected={scope === 'vocab'}
					onclick={() => (scope = 'vocab')}
				>
					Vocabulary & Idioms
				</button>
			</div>

			<div class="palette-results" role="listbox" aria-label="Search results">
				{#if !query.trim()}
					<p class="palette-empty">Type a keyword in English, Arabic, Russian, or Chinese to search across SQLite FTS5 & Vocabulary.</p>
				{:else if loading}
					<p class="palette-empty">Searching...</p>
				{:else if results.length === 0}
					<p class="palette-empty">No matches for "{query}".</p>
				{:else}
					{#each results as item, index}
						<button
							type="button"
							role="option"
							aria-selected={index === activeIndex}
							class="palette-item"
							class:active={index === activeIndex}
							onmouseenter={() => (activeIndex = index)}
							onclick={() => void selectResult(item)}
						>
							<div class="palette-item-top">
								<strong dir="auto">{item.title}</strong>
								<span class="mini-tag">{item.languageSlug} · {item.badge}</span>
							</div>
							<small dir="auto">{item.subtitle}</small>
							{#if item.snippet}
								<p dir="auto">{item.snippet}</p>
							{/if}
						</button>
					{/each}
				{/if}
			</div>
		</div>
	</div>
{/if}
