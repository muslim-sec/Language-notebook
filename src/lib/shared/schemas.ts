import { z } from 'zod';

export const cefrLevelSchema = z.string().trim().min(1).max(24);

export const languageInputSchema = z.object({
	slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase URL-safe words.'),
	name: z.string().trim().min(1).max(80),
	nativeName: z.string().trim().max(80).default(''),
	cefrLevel: cefrLevelSchema.default('A1'),
	speechLang: z.string().trim().min(2).max(35).default('en-US')
});

export type LanguageInput = z.infer<typeof languageInputSchema>;
