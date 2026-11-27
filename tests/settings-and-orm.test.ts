import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';
import { LanguageAlreadyExistsError } from '../src/lib/server/services/LanguageService';
import { UnsupportedLanguageTypographyError } from '../src/lib/server/services/SettingsService';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

describe('Drizzle Repositories & Persisted Settings Separation', () => {
	it('persists global appearance settings across database restarts independently of per-language overrides', async () => {
		directory = await mkdtemp(join(tmpdir(), 'language-notebook-settings-'));
		const dbPath = join(directory, 'notebook.db');

		const container1 = new ApplicationContainer(new DatabaseClient(dbPath));
		await container1.initialize();

		const russian = await container1.languageService.create({
			slug: 'russian',
			name: 'Russian',
			nativeName: 'Русский',
			flagCode: 'RU',
			cefrLevel: 'A1',
			speechLang: 'ru-RU',
			vocabSchemaJson: '[]'
		});
		expect(russian.slug).toBe('russian');

		await expect(
			container1.languageService.create({
				slug: 'russian',
				name: 'Russian Duplicate',
				nativeName: 'Русский',
				flagCode: 'RU',
				cefrLevel: 'A1',
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			})
		).rejects.toThrow(LanguageAlreadyExistsError);

		// Update global settings (including optional decorative Virgil headings, Arabic font size & LAN toggle)
		const savedGlobal = await container1.settingsService.updateGlobalSettings({
			theme: 'cocoa-dark',
			accent: 'sage',
			globalFont: 'sans',
			decorativeHandwriting: true,
			fontSizePx: 17,
			arabicFontSizePx: 19,
			ruledPaper: true,
			lanReadOnly: false
		});
		expect(savedGlobal).toEqual({
			theme: 'cocoa-dark',
			accent: 'sage',
			globalFont: 'sans',
			decorativeHandwriting: true,
			fontSizePx: 17,
			arabicFontSizePx: 19,
			ruledPaper: true,
			lanReadOnly: false
		});

		// Reject handwritten Virgil override on Russian
		await expect(
			container1.settingsService.updateLanguageDisplayOverride('russian', { fontFamily: 'virgil' })
		).rejects.toThrow(UnsupportedLanguageTypographyError);

		// Persist valid printed Cyrillic per-language override
		await container1.settingsService.updateLanguageDisplayOverride('russian', {
			fontFamily: 'printed-sans',
			fontSizePx: 18,
			fontWeight: 500,
			lineHeight: '1.7',
			textDirection: 'ltr'
		});
		container1.database.close();

		// Simulate full app restart against the same SQLite file
		const container2 = new ApplicationContainer(new DatabaseClient(dbPath));
		await container2.initialize();

		const reloadedGlobal = await container2.settingsService.getGlobalSettings();
		expect(reloadedGlobal).toEqual(savedGlobal);

		const reloadedRussianOverride = await container2.settingsService.getLanguageDisplayOverride('russian');
		expect(reloadedRussianOverride.fontFamily).toBe('printed-sans');
		expect(reloadedRussianOverride.fontSizePx).toBe(18);
		expect(reloadedRussianOverride.fontWeight).toBe(500);
		expect(reloadedRussianOverride.lineHeight).toBe('1.7');
		expect(reloadedRussianOverride.textDirection).toBe('ltr');

		// Global fontSizePx remains 17 while Russian override remains 18 (strictly decoupled)
		expect(reloadedGlobal.fontSizePx).toBe(17);

		// Reset Russian nullable overrides back to defaults -> Global Settings must stay untouched
		const resetOverride = await container2.settingsService.updateLanguageDisplayOverride('russian', {
			fontFamily: null,
			fontSizePx: null,
			fontWeight: null,
			lineHeight: null,
			textDirection: 'ltr'
		});
		expect(resetOverride.fontFamily).toBeNull();
		expect(resetOverride.fontSizePx).toBeNull();
		expect(resetOverride.fontWeight).toBeNull();
		expect(resetOverride.lineHeight).toBeNull();
		expect((await container2.settingsService.getGlobalSettings()).fontSizePx).toBe(17);
		container2.database.close();
	});
});
