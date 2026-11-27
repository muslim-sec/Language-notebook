<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { getContext, untrack } from 'svelte';
	import { restoreBrainBackup } from '$lib/client/api/backup';
	import { triggerVaultReindex, updateVaultRootPath } from '$lib/client/api/vault';
	import { SETTINGS_CONTEXT_KEY, type SettingsState } from '$lib/client/state/SettingsState.svelte';
	import AppSidebar from '$lib/client/ui/AppSidebar.svelte';
	import type { AccentColor, GlobalFont, Theme, VaultStatus } from '$lib/shared/contracts';
	import { renderMarkdownPreview } from '$lib/shared/markdown';
	import { resolveLanguageTypography } from '$lib/shared/typography';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const settingsState = getContext<SettingsState>(SETTINGS_CONTEXT_KEY);

	const initialVault = untrack(() => data.vaultStatus);
	let vaultStatus = $state<VaultStatus>(initialVault);
	let vaultPathInput = $state(initialVault.vaultRootPath ?? '');
	let vaultBusy = $state(false);
	let vaultNotice = $state<string | null>(null);
	let vaultError = $state<string | null>(null);

	let restoreJson = $state('');
	let restoreBusy = $state(false);
	let restoreNotice = $state<string | null>(null);
	let restoreError = $state<string | null>(null);

	$effect(() => {
		vaultStatus = data.vaultStatus;
	});

	const themes: { id: Theme; label: string; description: string }[] = [
		{ id: 'parchment', label: 'Warm Parchment', description: 'Cream paper canvas with charcoal ink.' },
		{ id: 'cocoa-dark', label: 'Deep Cocoa', description: 'Espresso and warm sepia dark surfaces.' },
		{ id: 'sepia', label: 'Warm Sepia', description: 'Aged notebook paper with low glare.' }
	];

	const accents: { id: AccentColor; label: string; hex: string }[] = [
		{ id: 'rose', label: 'Dusty Rose', hex: '#b86b77' },
		{ id: 'sage', label: 'Sage', hex: '#5e8068' },
		{ id: 'peach', label: 'Terracotta Peach', hex: '#c27652' },
		{ id: 'lavender', label: 'Lavender Slate', hex: '#7a749e' },
		{ id: 'cobalt', label: 'Soft Cobalt', hex: '#567a99' }
	];

	const globalFonts: { id: GlobalFont; label: string; description: string }[] = [
		{ id: 'monospace', label: 'JetBrains Mono', description: 'Crisp monospace UI chrome and metadata.' },
		{ id: 'sans', label: 'IBM Plex Sans', description: 'Clean printed editorial sans-serif.' }
	];

	const russianTypography = $derived(resolveLanguageTypography(settingsState.current, 'russian'));
	const arabicTypography = $derived(resolveLanguageTypography(settingsState.current, 'arabic'));
	const englishTypography = $derived(resolveLanguageTypography(settingsState.current, 'english'));

	const sampleMarkdownHtml = renderMarkdownPreview(`### الدرس ٢ — المقطع (Слог)

تُكتب اللغة الروسية بالأبجدية السيريلية. Example word: **молоко** (milk).

| الحرف | Russian | IPA |
| --- | --- | --- |
| أ | А а | [a] |
| أو | О о | [o] |

- Read aloud with printed Cyrillic letterforms.
- Reference: [IBM Plex](https://www.ibm.com/plex/)

\`\`\`ts
const word = "молоко";
\`\`\`
`);

	async function handleSaveVaultPath(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (vaultBusy || data.isRemoteReadOnly) return;
		vaultBusy = true;
		vaultError = null;
		vaultNotice = null;
		try {
			vaultStatus = await updateVaultRootPath(vaultPathInput.trim() || null);
			vaultNotice = vaultStatus.isAccessible
				? `Connected Obsidian vault (${vaultStatus.documentCount} Markdown files indexed).`
				: vaultStatus.isConfigured
					? null
					: 'Obsidian vault disconnected.';
			if (vaultStatus.error) vaultError = vaultStatus.error;
			await invalidateAll();
		} catch (err) {
			vaultError = err instanceof Error ? err.message : 'Unable to save vault folder.';
		} finally {
			vaultBusy = false;
		}
	}

	async function handleReindex(): Promise<void> {
		if (vaultBusy || data.isRemoteReadOnly) return;
		vaultBusy = true;
		vaultError = null;
		vaultNotice = null;
		try {
			vaultStatus = await triggerVaultReindex();
			vaultNotice = `Re-indexed vault (${vaultStatus.documentCount} Markdown files).`;
			await invalidateAll();
		} catch (err) {
			vaultError = err instanceof Error ? err.message : 'Unable to re-index vault.';
		} finally {
			vaultBusy = false;
		}
	}

	async function handleBackupFileUpload(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		restoreJson = await file.text();
	}

	async function handleRestoreBrain(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!restoreJson.trim() || restoreBusy || data.isRemoteReadOnly) return;
		restoreBusy = true;
		restoreError = null;
		restoreNotice = null;
		try {
			const res = await restoreBrainBackup(restoreJson);
			restoreNotice = `Atomic restore complete (${res.restoredCounts.languages ?? 0} languages, ${res.restoredCounts.vocabularyItems ?? 0} vocab items).`;
			restoreJson = '';
			await invalidateAll();
		} catch (err) {
			restoreError = err instanceof Error ? err.message : 'Unable to restore backup.';
		} finally {
			restoreBusy = false;
		}
	}
</script>

<main class="shell">
	<AppSidebar {vaultStatus} />

	<section class="workspace">
		<p class="eyebrow">Workspace & Appearance</p>
		<h1 class="handwriting-accent">Settings</h1>
		<p class="lede">
			Connect your local Obsidian vault folder and customize global themes, accents, and typography. Global settings stay
			strictly separate from per-language typography overrides.
		</p>

	{#if data.isRemoteReadOnly}
		<div class="status-banner">Read-only remote device mode is active. Settings can only be edited from localhost.</div>
	{/if}

	{#if settingsState.error}
		<div class="status-banner error" role="alert">{settingsState.error}</div>
	{:else if settingsState.savedNotice}
		<div class="status-banner" role="status">{settingsState.savedNotice}</div>
	{/if}

	<div class="settings-grid">
		<section class="settings-card" aria-labelledby="vault-heading">
			<h2 id="vault-heading">Obsidian Vault Folder</h2>
			<p>
				Point to your local Obsidian folder (for example <code>/Users/mac/Obsidian/Languages</code>). Markdown files stay
				on disk as your master source of truth and update live via filesystem watching.
			</p>

			<form class="form-stack" onsubmit={handleSaveVaultPath}>
				<label class="field">
					<span>Absolute macOS / PC Vault Path</span>
					<input
						type="text"
						placeholder="/Users/mac/Obsidian/Languages"
						disabled={data.isRemoteReadOnly || vaultBusy}
						bind:value={vaultPathInput}
					/>
				</label>
				<div class="modal-actions" style="justify-content: flex-start;">
					<button type="submit" class="button" disabled={data.isRemoteReadOnly || vaultBusy}>
						{vaultBusy ? 'Connecting...' : 'Save & Index Vault'}
					</button>
					{#if vaultStatus.isAccessible}
						<button type="button" class="secondary-button" disabled={data.isRemoteReadOnly || vaultBusy} onclick={handleReindex}>
							Re-index Now
						</button>
					{/if}
				</div>
			</form>

			{#if vaultError}
				<div class="status-banner error" role="alert">{vaultError}</div>
			{:else if vaultNotice}
				<div class="status-banner" role="status">{vaultNotice}</div>
			{:else if vaultStatus.isAccessible}
				<div class="status-banner">
					Connected: <code>{vaultStatus.vaultRootPath}</code> · {vaultStatus.documentCount} Markdown files indexed.
				</div>
			{/if}
		</section>

		<section class="settings-card" aria-labelledby="theme-heading">
			<h2 id="theme-heading">Notebook Theme</h2>
			<p>Warm paper and deep cocoa palettes tuned for long reading sessions.</p>
			<div class="option-grid">
				{#each themes as option}
					<button
						type="button"
						class="option-button"
						class:selected={settingsState.current.theme === option.id}
						disabled={data.isRemoteReadOnly}
						onclick={() => settingsState.update({ theme: option.id })}
					>
						<strong>{option.label}</strong>
						<span>{option.description}</span>
					</button>
				{/each}
			</div>
		</section>

		<section class="settings-card" aria-labelledby="accent-heading">
			<h2 id="accent-heading">Accent Color</h2>
			<p>Muted stationery accents applied consistently across active highlights and cards.</p>
			<div class="swatch-row">
				{#each accents as option}
					<button
						type="button"
						class="swatch-button"
						class:selected={settingsState.current.accent === option.id}
						disabled={data.isRemoteReadOnly}
						onclick={() => settingsState.update({ accent: option.id })}
					>
						<span class="swatch-dot" style={`background:${option.hex}`}></span>
						{option.label}
					</button>
				{/each}
			</div>
		</section>

		<section class="settings-card" aria-labelledby="typography-heading">
			<h2 id="typography-heading">Global Typography & Paper</h2>
			<p>
				Controls interface chrome and optional decorative headings. Individual language workspaces keep their own
				script-appropriate reading typography—Russian always defaults to standard printed Cyrillic, never Virgil.
			</p>

			<div class="option-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 18px;">
				{#each globalFonts as option}
					<button
						type="button"
						class="option-button"
						class:selected={settingsState.current.globalFont === option.id}
						disabled={data.isRemoteReadOnly}
						onclick={() => settingsState.update({ globalFont: option.id })}
					>
						<strong>{option.label}</strong>
						<span>{option.description}</span>
					</button>
				{/each}
			</div>

			<div class="control-row">
				<div class="control-label">
					<strong>Decorative Handwriting (Virgil)</strong>
					<small>Applies Virgil to decorative headings and sticky notes only—never normal learning text.</small>
				</div>
				<input
					aria-label="Enable decorative Virgil headings"
					type="checkbox"
					checked={settingsState.current.decorativeHandwriting}
					disabled={data.isRemoteReadOnly}
					onchange={(event) => settingsState.update({ decorativeHandwriting: event.currentTarget.checked })}
				/>
			</div>

			<div class="control-row">
				<div class="control-label">
					<strong>Base Font Size ({settingsState.current.fontSizePx}px)</strong>
					<small>Adjusts default global text scale across the workspace (13px–22px).</small>
				</div>
				<input
					aria-label="Base font size"
					type="range"
					min="13"
					max="22"
					step="1"
					value={settingsState.current.fontSizePx}
					disabled={data.isRemoteReadOnly}
					onchange={(event) => settingsState.update({ fontSizePx: Number(event.currentTarget.value) })}
				/>
			</div>

			<div class="control-row">
				<div class="control-label">
					<strong>Arabic Reading Font Size ({settingsState.current.arabicFontSizePx}px)</strong>
					<small>Scales self-hosted IBM Plex Sans Arabic for crisp RTL diacritics and reading comfort (14px–26px).</small>
				</div>
				<input
					aria-label="Arabic font size"
					type="range"
					min="14"
					max="26"
					step="1"
					value={settingsState.current.arabicFontSizePx}
					disabled={data.isRemoteReadOnly}
					onchange={(event) => settingsState.update({ arabicFontSizePx: Number(event.currentTarget.value) })}
				/>
			</div>

			<div class="control-row">
				<div class="control-label">
					<strong>Subtle Ruled Paper Lines</strong>
					<small>Adds faint horizontal notebook lines to reading and preview surfaces.</small>
				</div>
				<input
					aria-label="Enable ruled paper lines"
					type="checkbox"
					checked={settingsState.current.ruledPaper}
					disabled={data.isRemoteReadOnly}
					onchange={(event) => settingsState.update({ ruledPaper: event.currentTarget.checked })}
				/>
			</div>
		</section>

		<section class="settings-card" aria-labelledby="lan-heading">
			<h2 id="lan-heading">LAN & Remote Read-Only Preview</h2>
			<p>
				Allow phones or tablets on your local Wi-Fi or Tailscale network to browse and read your Markdown previews
				while your Mac/PC is running. Editing and mutations are always restricted to <code>127.0.0.1</code> / <code>::1</code>.
			</p>
			<div class="control-row">
				<div class="control-label">
					<strong>Allow LAN Read-Only Preview</strong>
					<small>When disabled, non-loopback GET requests are rejected with HTTP 403.</small>
				</div>
				<input
					aria-label="Allow LAN read-only preview"
					type="checkbox"
					checked={settingsState.current.lanReadOnly}
					disabled={data.isRemoteReadOnly}
					onchange={(event) => settingsState.update({ lanReadOnly: event.currentTarget.checked })}
				/>
			</div>
		</section>

		<section class="settings-card" aria-labelledby="backup-heading">
			<h2 id="backup-heading">Download My Brain (Backup & Atomic Restore)</h2>
			<p>
				Export all SQLite databases (languages, vocabulary, FSRS flashcards, review history, schedules, tasks,
				resources, sticky notes) as a portable JSON snapshot or readable Markdown digest. Restoring creates an
				automatic <code>.bak</code> safety copy before running an atomic SQLite transaction.
			</p>

			<div class="header-actions" style="margin-bottom: 18px;">
				<a class="button" href="/api/backup/export?format=json" download>Download Full JSON Backup</a>
				<a class="secondary-button" href="/api/backup/export?format=md" download>Download Markdown Digest</a>
			</div>

			{#if !data.isRemoteReadOnly}
				<form class="form-stack" onsubmit={handleRestoreBrain}>
					<label class="field">
						<span>Restore from JSON Backup File</span>
						<input type="file" accept=".json,application/json" onchange={handleBackupFileUpload} />
					</label>
					<label class="field">
						<span>Or Paste Backup JSON</span>
						<textarea
							class="import-textarea"
							rows="4"
							placeholder={'{"version": 1, "exportedAt": "...", "tables": {...}}'}
							bind:value={restoreJson}
						></textarea>
					</label>
					<div class="modal-actions" style="justify-content: flex-start;">
						<button type="submit" class="secondary-button" disabled={restoreBusy || !restoreJson.trim()}>
							{restoreBusy ? 'Restoring...' : 'Validate & Restore Atomically'}
						</button>
					</div>
				</form>
			{/if}

			{#if restoreError}
				<div class="status-banner error" role="alert">{restoreError}</div>
			{:else if restoreNotice}
				<div class="status-banner" role="status">{restoreNotice}</div>
			{/if}
		</section>

		<section class="settings-card ruled-surface" aria-labelledby="preview-heading">
			<h2 id="preview-heading">Multilingual Typography & Markdown Preview</h2>
			<p>Live verification of self-hosted fonts across English, printed Russian Cyrillic, Arabic RTL, and mixed notes.</p>

			<div class="preview-samples">
				<div class="sample-box">
					<header><span>Russian (Standard Printed Cyrillic)</span><code>{russianTypography.fontFamilyKey}</code></header>
					<p
						class="lang-content"
						data-script={russianTypography.script}
						dir={russianTypography.textDirection}
						style={`--lang-font-family: ${russianTypography.fontStack}; --lang-line-height: ${russianTypography.lineHeight};`}
					>
						Русский язык: молоко, говорить, сегодня, дерево. Ударение меняет смысл слова: замо́к и за́мок.
					</p>
				</div>

				<div class="sample-box">
					<header><span>Arabic RTL + Mixed Bilingual</span><code>{arabicTypography.fontFamilyKey}</code></header>
					<p
						class="lang-content"
						data-script={arabicTypography.script}
						dir="rtl"
						style={`--lang-font-family: ${arabicTypography.fontStack}; --lang-line-height: ${arabicTypography.lineHeight};`}
					>
						الأبجدية الروسية تتكون من 33 حرفاً مثل كلمة молоко وتُقرأ مع قواعد النبرة (Stress) في English وРусский.
					</p>
				</div>

				<div class="sample-box">
					<header><span>English LTR</span><code>{englishTypography.fontFamilyKey}</code></header>
					<p
						class="lang-content"
						data-script={englishTypography.script}
						dir="ltr"
						style={`--lang-font-family: ${englishTypography.fontStack}; --lang-line-height: ${englishTypography.lineHeight};`}
					>
						Self-hosted IBM Plex Sans, IBM Plex Sans Arabic, JetBrains Mono, and optional Virgil work offline.
					</p>
				</div>

				<div class="sample-box">
					<header><span>Markdown Rendering Check</span><code>dir="auto"</code></header>
					<div class="markdown-prose">{@html sampleMarkdownHtml}</div>
				</div>
			</div>
		</section>
	</div>
	</section>
</main>
