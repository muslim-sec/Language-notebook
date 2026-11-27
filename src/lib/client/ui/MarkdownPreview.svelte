<script module lang="ts">
	export type QuickAddSelection = {
		term: string;
		excerpt: string;
		documentId: string;
	};
</script>

<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import {
		getVaultDoc,
		saveVaultConflictCopy,
		saveVaultDoc,
		subscribeVaultEvents,
		toggleVaultDocLock,
		VaultConflictApiError
	} from '$lib/client/api/vault';
	import type { VaultConflictPayload, VaultDocumentDetail } from '$lib/shared/contracts';
	import { extractSentenceContext } from '$lib/shared/textContext';
	import ConflictDialog from './ConflictDialog.svelte';

	let {
		documentId,
		isRemoteReadOnly = false,
		onDocumentUpdated,
		onCopyCreated,
		onQuickAdd
	}: {
		documentId: string;
		isRemoteReadOnly?: boolean;
		onDocumentUpdated?: (doc: VaultDocumentDetail) => void;
		onCopyCreated?: (doc: VaultDocumentDetail) => void;
		onQuickAdd?: (selection: QuickAddSelection) => void;
	} = $props();

	let doc = $state<VaultDocumentDetail | null>(null);
	let loading = $state(false);
	let saving = $state(false);
	let isEditing = $state(false);
	let draft = $state('');
	let error = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let externalChangeWhileEditing = $state(false);
	let conflict = $state<VaultConflictPayload | null>(null);
	let pendingSelection = $state<QuickAddSelection | null>(null);
	let proseContainer = $state<HTMLDivElement | null>(null);

	const isDirty = $derived(isEditing && doc !== null && draft !== doc.rawContent);

	async function loadDocument(id: string): Promise<void> {
		loading = true;
		error = null;
		notice = null;
		externalChangeWhileEditing = false;
		conflict = null;
		pendingSelection = null;
		try {
			const loaded = await getVaultDoc(id);
			doc = loaded;
			draft = loaded.rawContent;
			isEditing = false;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to load Markdown document.';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		const id = documentId;
		if (id) void loadDocument(id);
	});

	$effect(() => {
		const unsubscribe = subscribeVaultEvents((event) => {
			if (!doc || event.documentId !== doc.id) return;
			if (event.type === 'delete') {
				notice = 'This file was removed from your Obsidian vault on disk.';
				return;
			}
			if (event.type === 'upsert') {
				if (isEditing) {
					externalChangeWhileEditing = true;
				} else {
					void loadDocument(doc.id).then(() => {
						notice = 'Updated live from Obsidian.';
					});
				}
			}
		});
		return unsubscribe;
	});

	beforeNavigate(({ cancel }) => {
		if (isDirty && typeof window !== 'undefined' && !window.confirm('Discard unsaved Markdown edits?')) {
			cancel();
		}
	});

	function readActiveSelection(): QuickAddSelection | null {
		if (!doc || isEditing || isRemoteReadOnly || !proseContainer || typeof window === 'undefined') return null;
		const sel = window.getSelection();
		if (!sel || sel.isCollapsed) return null;
		const term = sel.toString().trim();
		if (!term || term.length > 160) return null;

		const anchorNode = sel.anchorNode;
		if (!anchorNode || !proseContainer.contains(anchorNode)) return null;

		const anchorEl = anchorNode.nodeType === Node.ELEMENT_NODE ? (anchorNode as Element) : anchorNode.parentElement;
		const blockEl = anchorEl?.closest('p, li, td, th, blockquote, h1, h2, h3, h4, h5, h6') ?? proseContainer;
		const blockText = blockEl.textContent ?? term;
		let selectionOffset: number | undefined;
		if (sel.rangeCount > 0) {
			try {
				const activeRange = sel.getRangeAt(0);
				const prefixRange = document.createRange();
				prefixRange.setStart(blockEl, 0);
				prefixRange.setEnd(activeRange.startContainer, activeRange.startOffset);
				selectionOffset = prefixRange.toString().length;
			} catch {
				selectionOffset = undefined;
			}
		}
		const excerpt = extractSentenceContext(blockText, term, selectionOffset);
		return { term, excerpt, documentId: doc.id };
	}

	function handleProseSelection(): void {
		pendingSelection = readActiveSelection();
	}

	function handleProseContextMenu(event: MouseEvent): void {
		if (isRemoteReadOnly || isEditing || !onQuickAdd) return;
		const active = readActiveSelection();
		if (active) {
			event.preventDefault();
			pendingSelection = active;
			onQuickAdd(active);
		}
	}

	function handleProseKeydown(event: KeyboardEvent): void {
		if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'v') {
			const active = readActiveSelection() ?? pendingSelection;
			if (active && onQuickAdd && !isRemoteReadOnly) {
				event.preventDefault();
				onQuickAdd(active);
			}
		}
	}

	function triggerQuickAdd(): void {
		if (!pendingSelection || !onQuickAdd) return;
		onQuickAdd(pendingSelection);
	}

	function startEdit(): void {
		if (!doc || doc.isLocked || isRemoteReadOnly) return;
		draft = doc.rawContent;
		isEditing = true;
		pendingSelection = null;
		error = null;
		notice = null;
		externalChangeWhileEditing = false;
	}

	function cancelEdit(): void {
		if (doc) draft = doc.rawContent;
		isEditing = false;
		externalChangeWhileEditing = false;
		conflict = null;
		error = null;
	}

	async function handleSave(forceOverwrite = false): Promise<void> {
		if (!doc || saving || isRemoteReadOnly) return;
		saving = true;
		error = null;
		notice = null;
		try {
			const updated = await saveVaultDoc(doc.id, {
				content: draft,
				baseSha256: doc.contentSha256,
				baseMtimeMs: doc.fileMtimeMs,
				forceOverwrite
			});
			doc = updated;
			draft = updated.rawContent;
			isEditing = false;
			conflict = null;
			externalChangeWhileEditing = false;
			notice = 'Saved to Obsidian Markdown file.';
			onDocumentUpdated?.(updated);
		} catch (err) {
			if (err instanceof VaultConflictApiError) {
				conflict = err.conflict;
			} else {
				error = err instanceof Error ? err.message : 'Could not save file.';
			}
		} finally {
			saving = false;
		}
	}

	async function handleSaveCopy(): Promise<void> {
		if (!doc || saving) return;
		saving = true;
		try {
			const copy = await saveVaultConflictCopy(doc.id, draft);
			conflict = null;
			isEditing = false;
			notice = `Saved your draft as ${copy.relativePath}.`;
			onCopyCreated?.(copy);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not save copy.';
		} finally {
			saving = false;
		}
	}

	async function handleToggleLock(): Promise<void> {
		if (!doc || isRemoteReadOnly) return;
		error = null;
		try {
			const updated = await toggleVaultDocLock(doc.id, !doc.isLocked);
			doc = { ...doc, isLocked: updated.isLocked };
			if (updated.isLocked && isEditing) {
				isEditing = false;
			}
			notice = updated.isLocked ? 'File locked against accidental edits.' : 'File unlocked for quick editing.';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not toggle file lock.';
		}
	}

	function handleEditorKeydown(event: KeyboardEvent): void {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void handleSave(false);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			cancelEdit();
		}
	}
</script>

<svelte:window onkeydown={handleProseKeydown} />

<article class="doc-sheet ruled-surface">
	{#if loading && !doc}
		<p class="quiet-label">Loading Markdown file...</p>
	{:else if doc}
		<header class="doc-toolbar">
			<div>
				<p class="eyebrow">{doc.docType} · {doc.relativePath}</p>
				<h3 dir="auto">{doc.title}</h3>
			</div>
			<div class="doc-actions">
				<span class="mode-pill">{isEditing ? 'Quick Edit' : 'Read-Only Preview'}</span>
				{#if !isRemoteReadOnly}
					<button type="button" class="secondary-button" onclick={handleToggleLock}>
						{doc.isLocked ? 'Unlock' : 'Lock'}
					</button>
					{#if isEditing}
						<button type="button" class="secondary-button" disabled={saving} onclick={cancelEdit}>Cancel</button>
						<button type="button" class="button" disabled={saving} onclick={() => handleSave(false)}>
							{saving ? 'Saving...' : 'Save'}
						</button>
					{:else}
						<button
							type="button"
							class="button"
							disabled={doc.isLocked}
							title={doc.isLocked ? 'Unlock file before editing' : 'Switch to quick edit mode'}
							onclick={startEdit}
						>
							Edit
						</button>
					{/if}
				{/if}
			</div>
		</header>

		{#if pendingSelection && onQuickAdd && !isEditing && !isRemoteReadOnly}
			<div class="quick-add-bar" role="region" aria-label="Quick add vocabulary">
				<span>
					Selected: <strong dir="auto">"{pendingSelection.term}"</strong>
				</span>
				<button type="button" class="button" onclick={triggerQuickAdd}>
					Add to Vocabulary (Cmd/Ctrl+Shift+V)
				</button>
			</div>
		{/if}

		{#if doc.isLocked}
			<div class="status-banner">This file is locked against accidental edits. Click Unlock to make changes.</div>
		{/if}
		{#if externalChangeWhileEditing}
			<div class="status-banner error" role="alert">
				This file was modified externally in Obsidian while you were editing.
				<button type="button" class="text-button" onclick={() => doc && loadDocument(doc.id)}>Reload from disk</button>
			</div>
		{/if}
		{#if error}
			<div class="status-banner error" role="alert">{error}</div>
		{:else if notice}
			<div class="status-banner" role="status">{notice}</div>
		{/if}

		{#if isEditing}
			<div class="quick-editor">
				<textarea
					aria-label={`Edit ${doc.title}`}
					dir="auto"
					bind:value={draft}
					onkeydown={handleEditorKeydown}
				></textarea>
				<p class="editor-hint">Cmd/Ctrl+S to save directly to Obsidian · Esc to cancel</p>
			</div>
		{:else}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="markdown-prose"
				bind:this={proseContainer}
				onmouseup={handleProseSelection}
				onkeyup={handleProseSelection}
				oncontextmenu={handleProseContextMenu}
			>
				{@html doc.renderedHtml}
			</div>
			{#if onQuickAdd && !isRemoteReadOnly}
				<p class="editor-hint">Tip: Highlight or right-click any word (or press Cmd/Ctrl+Shift+V) to Quick-Add to Vocabulary.</p>
			{/if}
		{/if}
	{:else if error}
		<div class="status-banner error" role="alert">{error}</div>
	{/if}
</article>

{#if conflict}
	<ConflictDialog
		{conflict}
		localDraft={draft}
		busy={saving}
		onReloadDisk={() => doc && loadDocument(doc.id)}
		onSaveCopy={handleSaveCopy}
		onOverwriteDisk={() => handleSave(true)}
		onClose={() => (conflict = null)}
	/>
{/if}
