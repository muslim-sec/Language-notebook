import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language');
	const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'md';
	if (!languageSlug) {
		return json({ code: 'MISSING_LANGUAGE', message: 'Query parameter "language" is required.' }, { status: 400 });
	}
	const { vocabularyService } = await getContainer();
	const exported = await vocabularyService.exportForLanguage(languageSlug, format);
	return new Response(exported.body, {
		status: 200,
		headers: {
			'content-type': exported.contentType,
			'content-disposition': `attachment; filename="${exported.filename}"`
		}
	});
}
