import type { ApiError, GlobalAppearanceSettings } from '$lib/shared/contracts';
import type { GlobalAppearancePatch } from '$lib/shared/schemas';

export class SettingsApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly status: number
	) {
		super(message);
	}
}

export async function fetchGlobalSettings(fetcher: typeof fetch = fetch): Promise<GlobalAppearanceSettings> {
	const response = await fetcher('/api/settings');
	if (!response.ok) {
		const payload = (await response.json().catch(() => null)) as ApiError | null;
		throw new SettingsApiError(payload?.code ?? 'SETTINGS_LOAD_FAILED', payload?.message ?? 'Could not load settings.', response.status);
	}
	const data = (await response.json()) as { settings: GlobalAppearanceSettings };
	return data.settings;
}

export async function patchGlobalSettings(
	patch: GlobalAppearancePatch,
	fetcher: typeof fetch = fetch
): Promise<GlobalAppearanceSettings> {
	const response = await fetcher('/api/settings', {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) {
		const payload = (await response.json().catch(() => null)) as ApiError | null;
		throw new SettingsApiError(payload?.code ?? 'SETTINGS_SAVE_FAILED', payload?.message ?? 'Could not save settings.', response.status);
	}
	const data = (await response.json()) as { settings: GlobalAppearanceSettings };
	return data.settings;
}
