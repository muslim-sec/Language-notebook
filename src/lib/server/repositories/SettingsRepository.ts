import { eq, inArray } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { appSettings, languageDisplaySettings, type LanguageDisplaySettingsRow } from '$lib/server/db/schema';
import type { LanguageFontFamily, LanguageTypographyOverride, TextDirection } from '$lib/shared/contracts';
import { languageFontFamilySchema, textDirectionSchema } from '$lib/shared/schemas';

function toLanguageOverride(row: LanguageDisplaySettingsRow): LanguageTypographyOverride {
	const parsedFont = row.fontFamily ? languageFontFamilySchema.safeParse(row.fontFamily) : null;
	const parsedDirection = textDirectionSchema.safeParse(row.textDirection);
	return {
		languageId: row.languageId,
		fontFamily: parsedFont?.success ? (parsedFont.data as LanguageFontFamily) : null,
		fontSizePx: row.fontSizePx,
		fontWeight: row.fontWeight,
		lineHeight: row.lineHeight,
		textDirection: parsedDirection.success ? (parsedDirection.data as TextDirection) : 'auto',
		updatedAt: row.updatedAt
	};
}

export class SettingsRepository {
	constructor(private readonly database: DatabaseClient) {}

	async getGlobalValues(keys: readonly string[]): Promise<Map<string, string>> {
		if (!keys.length) return new Map();
		const rows = await this.database.orm
			.select()
			.from(appSettings)
			.where(inArray(appSettings.key, [...keys]));
		return new Map(rows.map((row) => [row.key, row.value]));
	}

	async upsertGlobalValues(entries: ReadonlyArray<readonly [string, string]>): Promise<void> {
		if (!entries.length) return;
		const now = Date.now();
		await this.database.orm.transaction(async (tx) => {
			for (const [key, value] of entries) {
				await tx
					.insert(appSettings)
					.values({ key, value, updatedAt: now })
					.onConflictDoUpdate({
						target: appSettings.key,
						set: { value, updatedAt: now }
					});
			}
		});
	}

	async findLanguageOverride(languageId: string): Promise<LanguageTypographyOverride | undefined> {
		const row = await this.database.orm
			.select()
			.from(languageDisplaySettings)
			.where(eq(languageDisplaySettings.languageId, languageId))
			.get();
		return row ? toLanguageOverride(row) : undefined;
	}

	async listLanguageOverrides(): Promise<LanguageTypographyOverride[]> {
		const rows = await this.database.orm.select().from(languageDisplaySettings);
		return rows.map(toLanguageOverride);
	}

	async upsertLanguageOverride(override: LanguageTypographyOverride): Promise<LanguageTypographyOverride> {
		await this.database.orm
			.insert(languageDisplaySettings)
			.values({
				languageId: override.languageId,
				fontFamily: override.fontFamily,
				fontSizePx: override.fontSizePx,
				fontWeight: override.fontWeight,
				lineHeight: override.lineHeight,
				textDirection: override.textDirection,
				updatedAt: override.updatedAt
			})
			.onConflictDoUpdate({
				target: languageDisplaySettings.languageId,
				set: {
					fontFamily: override.fontFamily,
					fontSizePx: override.fontSizePx,
					fontWeight: override.fontWeight,
					lineHeight: override.lineHeight,
					textDirection: override.textDirection,
					updatedAt: override.updatedAt
				}
			});
		return override;
	}
}
