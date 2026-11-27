import type { GlobalAppearanceSettings, LanguageTypographyOverride } from '$lib/shared/contracts';
import {
	accentColorSchema,
	globalFontSchema,
	type GlobalAppearancePatch,
	type LanguageTypographyOverridePatch,
	themeSchema
} from '$lib/shared/schemas';
import { DEFAULT_GLOBAL_SETTINGS, detectScriptFamily, getDefaultLanguageTypography } from '$lib/shared/typography';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import type { SettingsRepository } from '$lib/server/repositories/SettingsRepository';

const GLOBAL_KEYS = {
	theme: 'appearance.theme',
	accent: 'appearance.accent',
	globalFont: 'appearance.globalFont',
	decorativeHandwriting: 'appearance.decorativeHandwriting',
	fontSizePx: 'appearance.fontSizePx',
	arabicFontSizePx: 'appearance.arabicFontSizePx',
	ruledPaper: 'appearance.ruledPaper',
	lanReadOnly: 'network.lanReadOnly'
} as const;

export class LanguageNotFoundError extends Error {
	constructor(slug: string) {
		super(`Language "${slug}" was not found.`);
	}
}

export class UnsupportedLanguageTypographyError extends Error {
	constructor(message: string) {
		super(message);
	}
}

/**
 * Owns persisted global appearance settings and per-language typography overrides
 * as strictly separated domains.
 */
export class SettingsService {
	constructor(
		private readonly settings: SettingsRepository,
		private readonly languages: LanguageRepository
	) {}

	async getGlobalSettings(): Promise<GlobalAppearanceSettings> {
		const stored = await this.settings.getGlobalValues(Object.values(GLOBAL_KEYS));

		const themeResult = themeSchema.safeParse(stored.get(GLOBAL_KEYS.theme));
		const accentResult = accentColorSchema.safeParse(stored.get(GLOBAL_KEYS.accent));
		const fontResult = globalFontSchema.safeParse(stored.get(GLOBAL_KEYS.globalFont));
		const rawHandwriting = stored.get(GLOBAL_KEYS.decorativeHandwriting);
		const rawFontSize = Number(stored.get(GLOBAL_KEYS.fontSizePx));
		const rawArabicFontSize = Number(stored.get(GLOBAL_KEYS.arabicFontSizePx));
		const rawRuled = stored.get(GLOBAL_KEYS.ruledPaper);
		const rawLanReadOnly = stored.get(GLOBAL_KEYS.lanReadOnly);

		return {
			theme: themeResult.success ? themeResult.data : DEFAULT_GLOBAL_SETTINGS.theme,
			accent: accentResult.success ? accentResult.data : DEFAULT_GLOBAL_SETTINGS.accent,
			globalFont: fontResult.success ? fontResult.data : DEFAULT_GLOBAL_SETTINGS.globalFont,
			decorativeHandwriting:
				rawHandwriting === undefined ? DEFAULT_GLOBAL_SETTINGS.decorativeHandwriting : rawHandwriting === 'true',
			fontSizePx:
				Number.isInteger(rawFontSize) && rawFontSize >= 13 && rawFontSize <= 22
					? rawFontSize
					: DEFAULT_GLOBAL_SETTINGS.fontSizePx,
			arabicFontSizePx:
				Number.isInteger(rawArabicFontSize) && rawArabicFontSize >= 14 && rawArabicFontSize <= 26
					? rawArabicFontSize
					: DEFAULT_GLOBAL_SETTINGS.arabicFontSizePx,
			ruledPaper: rawRuled === undefined ? DEFAULT_GLOBAL_SETTINGS.ruledPaper : rawRuled === 'true',
			lanReadOnly: rawLanReadOnly === undefined ? DEFAULT_GLOBAL_SETTINGS.lanReadOnly : rawLanReadOnly === 'true'
		};
	}

	async updateGlobalSettings(patch: GlobalAppearancePatch): Promise<GlobalAppearanceSettings> {
		const entries: Array<[string, string]> = [];
		if (patch.theme !== undefined) entries.push([GLOBAL_KEYS.theme, patch.theme]);
		if (patch.accent !== undefined) entries.push([GLOBAL_KEYS.accent, patch.accent]);
		if (patch.globalFont !== undefined) entries.push([GLOBAL_KEYS.globalFont, patch.globalFont]);
		if (patch.decorativeHandwriting !== undefined) {
			entries.push([GLOBAL_KEYS.decorativeHandwriting, String(patch.decorativeHandwriting)]);
		}
		if (patch.fontSizePx !== undefined) entries.push([GLOBAL_KEYS.fontSizePx, String(patch.fontSizePx)]);
		if (patch.arabicFontSizePx !== undefined) {
			entries.push([GLOBAL_KEYS.arabicFontSizePx, String(patch.arabicFontSizePx)]);
		}
		if (patch.ruledPaper !== undefined) entries.push([GLOBAL_KEYS.ruledPaper, String(patch.ruledPaper)]);
		if (patch.lanReadOnly !== undefined) entries.push([GLOBAL_KEYS.lanReadOnly, String(patch.lanReadOnly)]);

		await this.settings.upsertGlobalValues(entries);
		return this.getGlobalSettings();
	}

	async getLanguageDisplayOverride(slug: string): Promise<LanguageTypographyOverride> {
		const language = await this.languages.findBySlug(slug);
		if (!language) throw new LanguageNotFoundError(slug);
		const existing = await this.settings.findLanguageOverride(language.id);
		if (existing) return existing;
		const defaults = getDefaultLanguageTypography(language.slug);
		return {
			languageId: language.id,
			fontFamily: null,
			fontSizePx: null,
			fontWeight: null,
			lineHeight: null,
			textDirection: defaults.textDirection,
			updatedAt: 0
		};
	}

	async listLanguageDisplayOverridesBySlug(): Promise<Record<string, LanguageTypographyOverride>> {
		const [allLanguages, allOverrides] = await Promise.all([
			this.languages.list(),
			this.settings.listLanguageOverrides()
		]);
		const byId = new Map(allOverrides.map((item) => [item.languageId, item]));
		const result: Record<string, LanguageTypographyOverride> = {};
		for (const language of allLanguages) {
			const override = byId.get(language.id);
			if (override) result[language.slug] = override;
		}
		return result;
	}

	async updateLanguageDisplayOverride(
		slug: string,
		patch: LanguageTypographyOverridePatch
	): Promise<LanguageTypographyOverride> {
		const language = await this.languages.findBySlug(slug);
		if (!language) throw new LanguageNotFoundError(slug);

		if (detectScriptFamily(language.slug) === 'cyrillic' && patch.fontFamily === 'virgil') {
			throw new UnsupportedLanguageTypographyError(
				'Russian and Cyrillic workspaces use standard printed letterforms rather than handwritten Virgil.'
			);
		}

		const current = await this.getLanguageDisplayOverride(slug);
		const next: LanguageTypographyOverride = {
			languageId: language.id,
			fontFamily: patch.fontFamily === undefined ? current.fontFamily : patch.fontFamily,
			fontSizePx: patch.fontSizePx === undefined ? current.fontSizePx : patch.fontSizePx,
			fontWeight: patch.fontWeight === undefined ? current.fontWeight : patch.fontWeight,
			lineHeight: patch.lineHeight === undefined ? current.lineHeight : patch.lineHeight,
			textDirection: patch.textDirection === undefined ? current.textDirection : patch.textDirection,
			updatedAt: Date.now()
		};

		return this.settings.upsertLanguageOverride(next);
	}
}
