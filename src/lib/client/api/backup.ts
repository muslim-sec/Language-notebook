import type { ApiError } from '$lib/shared/contracts';

export async function restoreBrainBackup(
	jsonText: string,
	fetcher: typeof fetch = fetch
): Promise<{ backupPath: string | null; restoredCounts: Record<string, number> }> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(jsonText);
	} catch {
		throw new Error('The provided backup file is not valid JSON.');
	}
	const response = await fetcher('/api/backup/restore', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(parsed)
	});
	if (!response.ok) {
		const payload = (await response.json().catch(() => ({}))) as Partial<ApiError>;
		throw new Error(payload.message ?? 'Unable to restore backup.');
	}
	return (await response.json()) as { backupPath: string | null; restoredCounts: Record<string, number> };
}
