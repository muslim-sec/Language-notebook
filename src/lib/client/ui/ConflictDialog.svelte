<script lang="ts">
	import type { VaultConflictPayload } from '$lib/shared/contracts';

	let {
		conflict,
		localDraft,
		busy = false,
		onReloadDisk,
		onSaveCopy,
		onOverwriteDisk,
		onClose
	}: {
		conflict: VaultConflictPayload;
		localDraft: string;
		busy?: boolean;
		onReloadDisk: () => void;
		onSaveCopy: () => void;
		onOverwriteDisk: () => void;
		onClose: () => void;
	} = $props();
</script>

<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="conflict-dialog-title">
	<div class="modal-card modal-wide">
		<p class="eyebrow">External Edit Detected (409 Conflict)</p>
		<h2 id="conflict-dialog-title">This file changed on disk</h2>
		<p class="modal-copy">
			{conflict.message} Nothing was overwritten. Choose how to resolve your draft against the version currently saved
			in your Obsidian vault.
		</p>

		<div class="conflict-compare">
			<section>
				<h3>Your Unsaved Draft</h3>
				<pre dir="auto">{localDraft}</pre>
			</section>
			<section>
				<h3>Current Disk Version (Obsidian)</h3>
				<pre dir="auto">{conflict.diskContent}</pre>
			</section>
		</div>

		<div class="modal-actions">
			<button type="button" class="secondary-button" disabled={busy} onclick={onClose}>Back to Editor</button>
			<button type="button" class="secondary-button" disabled={busy} onclick={onReloadDisk}>
				Reload Disk Version
			</button>
			<button type="button" class="secondary-button" disabled={busy} onclick={onSaveCopy}>
				Save Draft as Copy
			</button>
			<button type="button" class="danger-button" disabled={busy} onclick={onOverwriteDisk}>
				Overwrite Disk File
			</button>
		</div>
	</div>
</div>
