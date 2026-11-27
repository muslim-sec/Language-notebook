import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { ResourceNotFoundError } from '$lib/server/services/ResourceService';
import { resourceCreateSchema } from '$lib/shared/schemas';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language')?.trim().toLowerCase() ?? '';
	if (!languageSlug) return json({ resources: [] });
	const { resourceService } = await getContainer();
	const resources = await resourceService.listResources(languageSlug);
	return json({ resources });
}

export async function POST({ request }: { request: Request }) {
	try {
		const raw = await request.json();
		const parsed = resourceCreateSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_RESOURCE', message: parsed.error.issues[0]?.message ?? 'Invalid resource payload.' },
				{ status: 400 }
			);
		}
		const { resourceService } = await getContainer();
		const resource = await resourceService.createResource(parsed.data);
		return json({ resource }, { status: 201 });
	} catch (error) {
		if (error instanceof ResourceNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
