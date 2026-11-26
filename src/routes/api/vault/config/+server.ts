import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { vaultConfigSchema } from '$lib/shared/schemas';

export async function GET() {
	const { vaultService } = await getContainer();
	return json({ status: await vaultService.getStatus() });
}

export async function PATCH({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vaultConfigSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_VAULT_PATH', message: 'Please enter a valid folder path.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	const { vaultService } = await getContainer();
	const status = await vaultService.configureVaultPath(parsed.data.vaultRootPath);
	return json({ status });
}

export async function POST() {
	const { vaultService } = await getContainer();
	const result = await vaultService.reconcileOnBoot();
	return json({ result, status: await vaultService.getStatus() });
}
