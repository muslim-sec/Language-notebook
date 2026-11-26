import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { globalAppearancePatchSchema } from '$lib/shared/schemas';

export async function GET() {
	const { settingsService } = await getContainer();
	return json({ settings: await settingsService.getGlobalSettings() });
}

export async function PATCH({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = globalAppearancePatchSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_SETTINGS', message: 'Please check the settings values.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	const { settingsService } = await getContainer();
	const settings = await settingsService.updateGlobalSettings(parsed.data);
	return json({ settings });
}
