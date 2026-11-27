import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { InvalidBackupPayloadError } from '$lib/server/services/BackupService';

export async function POST({ request }: { request: Request }) {
	try {
		const raw = await request.json();
		const { backupService } = await getContainer();
		const result = await backupService.restoreFromJson(raw);
		return json({ ok: true, ...result });
	} catch (error) {
		if (error instanceof InvalidBackupPayloadError || error instanceof SyntaxError) {
			return json({ code: 'INVALID_BACKUP', message: error.message }, { status: 400 });
		}
		throw error;
	}
}
