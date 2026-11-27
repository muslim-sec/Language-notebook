<script lang="ts">
	import { getContext, untrack } from 'svelte';
	import { updateLanguage } from '$lib/client/api/languages';
	import { patchLanguageDisplaySettings } from '$lib/client/api/settings';
	import { SETTINGS_CONTEXT_KEY, type SettingsState } from '$lib/client/state/SettingsState.svelte';
	import {
		LANGUAGE_COVER_PRESETS,
		type Language,
		type LanguageFontFamily,
		type LanguageTypographyOverride,
		type TextDirection
	} from '$lib/shared/contracts';
	import {
		DEFAULT_GLOBAL_SETTINGS,
		detectScriptFamily,
		getDefaultLanguageTypography,
		resolveLanguageTypography
	} from '$lib/shared/typography';
	import AudioPlayButton from './AudioPlayButton.svelte';

	let {
		language,
		languageOverride = null,
		isRemoteReadOnly = false,
		onChanged
	}: {
		language: Language;
		languageOverride?: LanguageTypographyOverride | null;
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	const settingsState = getContext<SettingsState | undefined>(SETTINGS_CONTEXT_KEY);
	const script = $derived(detectScriptFamily(language.slug));
	const defaults = $derived(getDefaultLanguageTypography(language.slug));
	const isCyrillic = $derived(script === 'cyrillic');

	// Seed local form values from initial props without triggering reactive loop warnings
	const initial = untrack(() => ({
		override: languageOverride,
		lang: language,
		fallbackDir: getDefaultLanguageTypography(language.slug).textDirection
	}));

	let fontFamily = $state<'' | LanguageFontFamily>(initial.override?.fontFamily ?? '');
	let fontSizePx = $state<number | null>(initial.override?.fontSizePx ?? null);
	let fontWeight = $state<string>(initial.override?.fontWeight ? String(initial.override.fontWeight) : '');
	let lineHeight = $state<string>(initial.override?.lineHeight ?? '');
	let textDirection = $state<TextDirection>(initial.override?.textDirection ?? initial.fallbackDir);

	let cefrLevel = $state(initial.lang.cefrLevel);
	let speechLang = $state(initial.lang.speechLang);
	let dictionaryUrl = $state(initial.lang.dictionaryUrl ?? '');
	let coverImageUrl = $state(initial.lang.coverImageUrl ?? 'preset:lavender');

	let typoSaving = $state(false);
	let typoNotice = $state<string | null>(null);
	let typoError = $state<string | null>(null);

	let profileSaving = $state(false);
	let profileNotice = $state<string | null>(null);
	let profileError = $state<string | null>(null);

	const livePreviewTypography = $derived(
		resolveLanguageTypography(settingsState?.current ?? DEFAULT_GLOBAL_SETTINGS, language.slug, {
			fontFamily: fontFamily || null,
			fontSizePx,
			fontWeight: fontWeight ? Number(fontWeight) : null,
			lineHeight: lineHeight || null,
			textDirection
		})
	);

	const sampleText = $derived.by(() => {
		if (script === 'cyrillic') {
			return {
				word: 'молоко',
				sentence: 'Русский язык: Я пью свежее молокó утром. Ударение меняет смысл: замо́к и за́мок.'
			};
		}
		if (script === 'arabic') {
			return {
				word: 'كتاب',
				sentence: 'تُعرض النصوص العربية بخط IBM Plex Sans Arabic الواضح مع دعم كامل للاتجاه من اليمين إلى اليسار.'
			};
		}
		return {
			word: language.nativeName || language.name,
			sentence: `Reading ${language.name} in context builds lasting intuition for grammar, nuance, and natural rhythm.`
		};
	});

	async function handleSaveTypography(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (typoSaving || isRemoteReadOnly) return;
		typoSaving = true;
		typoError = null;
		typoNotice = null;
		try {
			await patchLanguageDisplaySettings(language.slug, {
				fontFamily: fontFamily ? (fontFamily as LanguageFontFamily) : null,
				fontSizePx,
				fontWeight: fontWeight ? Number(fontWeight) : null,
				lineHeight: lineHeight || null,
				textDirection
			});
			typoNotice = `Saved ${language.name} display settings (independent of Global Settings).`;
			onChanged();
		} catch (err) {
			typoError = err instanceof Error ? err.message : 'Unable to save language display settings.';
		} finally {
			typoSaving = false;
		}
	}

	async function handleResetTypography(): Promise<void> {
		if (typoSaving || isRemoteReadOnly) return;
		typoSaving = true;
		typoError = null;
		typoNotice = null;
		try {
			await patchLanguageDisplaySettings(language.slug, {
				fontFamily: null,
				fontSizePx: null,
				fontWeight: null,
				lineHeight: null,
				textDirection: defaults.textDirection
			});
			fontFamily = '';
			fontSizePx = null;
			fontWeight = '';
			lineHeight = '';
			textDirection = defaults.textDirection;
			typoNotice = `Reset ${language.name} typography to script defaults.`;
			onChanged();
		} catch (err) {
			typoError = err instanceof Error ? err.message : 'Unable to reset typography overrides.';
		} finally {
			typoSaving = false;
		}
	}

	async function handleSaveProfile(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (profileSaving || isRemoteReadOnly) return;
		profileSaving = true;
		profileError = null;
		profileNotice = null;
		try {
			await updateLanguage(language.slug, {
				cefrLevel: cefrLevel.trim() || language.cefrLevel,
				speechLang: speechLang.trim() || language.speechLang,
				dictionaryUrl: dictionaryUrl.trim() || null,
				coverImageUrl: coverImageUrl || null
			});
			profileNotice = `Updated ${language.name} learning profile & speech locale.`;
			onChanged();
		} catch (err) {
			profileError = err instanceof Error ? err.message : 'Unable to update language profile.';
		} finally {
			profileSaving = false;
		}
	}
</script>

<div class="lang-settings-stack">
	{#if isRemoteReadOnly}
		<div class="status-banner">Read-only remote device mode is active. Per-language settings can only be edited from localhost.</div>
	{/if}

	<section class="settings-card" aria-labelledby="lang-typo-heading">
		<div class="sticky-header" style="margin-bottom: 10px;">
			<div>
				<p class="eyebrow">Independent From Global Settings</p>
				<h3 id="lang-typo-heading">{language.name} Typography & Reading Direction</h3>
			</div>
			<span class="override-pill">Script: {script}</span>
		</div>
		<p class="modal-copy">
			Customize how {language.name} lessons, vocabulary, and flashcards render without changing Global Settings or any
			other language workspace.
		</p>

		{#if typoError}
			<div class="status-banner error" role="alert">{typoError}</div>
		{:else if typoNotice}
			<div class="status-banner" role="status">{typoNotice}</div>
		{/if}

		<form class="form-stack" onsubmit={handleSaveTypography}>
			<div class="form-row-2">
				<label class="field">
					<span>Font Family</span>
					<select aria-label={`${language.name} font family`} disabled={isRemoteReadOnly || typoSaving} bind:value={fontFamily}>
						<option value="">Default ({defaults.fontFamily})</option>
						<option value="printed-sans">IBM Plex Sans (Printed)</option>
						<option value="arabic-sans">IBM Plex Sans Arabic</option>
						<option value="monospace">JetBrains Mono</option>
						<option value="virgil" disabled={isCyrillic}>
							Virgil (Handwriting){isCyrillic ? ' — Disabled for Cyrillic' : ''}
						</option>
					</select>
				</label>

				<label class="field">
					<span>Text Direction</span>
					<select aria-label={`${language.name} text direction`} disabled={isRemoteReadOnly || typoSaving} bind:value={textDirection}>
						<option value="auto">Auto (BiDi)</option>
						<option value="ltr">LTR (Left-to-Right)</option>
						<option value="rtl">RTL (Right-to-Left)</option>
					</select>
				</label>
			</div>

			{#if isCyrillic}
				<p class="editor-hint" style="margin-top: -6px;">
					Printed Cyrillic invariant active: Russian and Cyrillic study content stays upright and printed, never Virgil handwriting.
				</p>
			{/if}

			<div class="form-row-3">
				<label class="field">
					<span>Font Size ({fontSizePx ? `${fontSizePx}px override` : `Global (${livePreviewTypography.fontSizePx}px)`})</span>
					<input
						aria-label={`${language.name} font size`}
						type="range"
						min="13"
						max="26"
						step="1"
						disabled={isRemoteReadOnly || typoSaving}
						value={fontSizePx ?? livePreviewTypography.fontSizePx}
						oninput={(e) => (fontSizePx = Number(e.currentTarget.value))}
					/>
				</label>

				<label class="field">
					<span>Font Weight</span>
					<select aria-label={`${language.name} font weight`} disabled={isRemoteReadOnly || typoSaving} bind:value={fontWeight}>
						<option value="">Default (400)</option>
						<option value="300">300 — Light</option>
						<option value="400">400 — Regular</option>
						<option value="500">500 — Medium</option>
						<option value="600">600 — Semi-Bold</option>
						<option value="700">700 — Bold</option>
					</select>
				</label>

				<label class="field">
					<span>Line Height</span>
					<select aria-label={`${language.name} line height`} disabled={isRemoteReadOnly || typoSaving} bind:value={lineHeight}>
						<option value="">Default ({defaults.lineHeight})</option>
						<option value="1.4">1.4 — Compact</option>
						<option value="1.65">1.65 — Balanced</option>
						<option value="1.8">1.8 — Relaxed</option>
						<option value="2.0">2.0 — Spacious</option>
					</select>
				</label>
			</div>

			<div class="lang-preview-box ruled-surface">
				<header>
					<span>Live {language.name} Preview</span>
					<code>
						{livePreviewTypography.fontFamilyKey} · {livePreviewTypography.fontSizePx}px · w{livePreviewTypography.fontWeight} · lh {livePreviewTypography.lineHeight}
					</code>
				</header>
				<p
					class="lang-content"
					data-script={livePreviewTypography.script}
					dir={livePreviewTypography.textDirection}
					style={`--lang-font-family: ${livePreviewTypography.fontStack}; --lang-font-size: ${livePreviewTypography.fontSizePx}px; --lang-font-weight: ${livePreviewTypography.fontWeight}; --lang-line-height: ${livePreviewTypography.lineHeight};`}
				>
					{sampleText.sentence}
				</p>
			</div>

			{#if !isRemoteReadOnly}
				<div class="modal-actions" style="justify-content: flex-start;">
					<button type="submit" class="button" disabled={typoSaving}>
						{typoSaving ? 'Saving...' : 'Save Typography Settings'}
					</button>
					<button type="button" class="secondary-button" disabled={typoSaving} onclick={() => void handleResetTypography()}>
						Reset to Language Defaults
					</button>
				</div>
			{/if}
		</form>
	</section>

	<section class="settings-card" aria-labelledby="lang-profile-heading">
		<p class="eyebrow">Workspace Profile & Speech</p>
		<h3 id="lang-profile-heading">{language.name} Study Preferences</h3>
		<p class="modal-copy">
			Configure your CEFR target, pronunciation locale, reference dictionary, and workspace accent.
		</p>

		{#if profileError}
			<div class="status-banner error" role="alert">{profileError}</div>
		{:else if profileNotice}
			<div class="status-banner" role="status">{profileNotice}</div>
		{/if}

		<form class="form-stack" onsubmit={handleSaveProfile}>
			<div class="form-row-2">
				<label class="field">
					<span>CEFR Level</span>
					<input type="text" disabled={isRemoteReadOnly || profileSaving} bind:value={cefrLevel} />
				</label>
				<label class="field">
					<span>Speech Locale (BCP-47)</span>
					<input type="text" placeholder="ru-RU / en-GB / ar-SA" disabled={isRemoteReadOnly || profileSaving} bind:value={speechLang} />
				</label>
			</div>

			<div class="control-row" style="border-top: 0; padding: 4px 0;">
				<div class="control-label">
					<strong>Test Pronunciation ({speechLang || language.speechLang})</strong>
					<small>Sample term: "{sampleText.word}"</small>
				</div>
				<AudioPlayButton text={sampleText.word} speechLang={speechLang || language.speechLang} />
			</div>

			<label class="field">
				<span>Dictionary URL</span>
				<input
					type="url"
					placeholder="https://context.reverso.net/translation/"
					disabled={isRemoteReadOnly || profileSaving}
					bind:value={dictionaryUrl}
				/>
			</label>

			<fieldset class="field-group">
				<legend>Workspace Accent Preset</legend>
				<div class="swatch-row">
					{#each LANGUAGE_COVER_PRESETS as preset}
						<button
							type="button"
							class="swatch-button"
							class:selected={coverImageUrl === preset.id}
							disabled={isRemoteReadOnly || profileSaving}
							onclick={() => (coverImageUrl = preset.id)}
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</fieldset>

			{#if !isRemoteReadOnly}
				<div class="modal-actions" style="justify-content: flex-start;">
					<button type="submit" class="button" disabled={profileSaving}>
						{profileSaving ? 'Saving...' : 'Save Workspace Profile'}
					</button>
				</div>
			{/if}
		</form>
	</section>

	<section class="settings-card" aria-labelledby="lang-tts-heading">
		<p class="eyebrow">Extensible Audio Architecture</p>
		<h3 id="lang-tts-heading">Voice & TTS Provider</h3>
		<p class="modal-copy" style="margin-bottom: 0;">
			Current playback order for {language.name}: <strong>1) Attached local audio clips</strong> (stored inside
			<code>_attachments/audio/</code>) -> <strong>2) Browser Web Speech API</strong> (<code>{language.speechLang}</code>,
			1.0x and 0.75x). This panel is structured to host per-language BYOK TTS provider, voice, accent, and speed controls
			in a future phase without changing the workspace layout.
		</p>
	</section>
</div>
