export type Theme = 'parchment' | 'cocoa-dark' | 'sepia';

export type Language = {
	id: string;
	slug: string;
	name: string;
	nativeName: string;
	cefrLevel: string;
	speechLang: string;
	isArchived: boolean;
};

export type ApiError = {
	code: string;
	message: string;
};
