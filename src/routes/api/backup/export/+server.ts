import { getContainer } from '$lib/server/config/container';

export async function GET({ url }: { url: URL }) {
	const format = url.searchParams.get('format') === 'md' ? 'md' : 'json';
	const { backupService } = await getContainer();

	const exported = format === 'md' ? await backupService.exportMarkdownDigest() : await backupService.exportJson();
	return new Response(exported.body, {
		status: 200,
		headers: {
			'content-type': exported.contentType,
			'content-disposition': `attachment; filename="${exported.filename}"`,
			'cache-control': 'no-store'
		}
	});
}
