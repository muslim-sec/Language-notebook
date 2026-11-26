import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultAssetForbiddenError } from '$lib/server/storage/ObsidianVaultAdapter';
import { VaultNotAccessibleError, VaultPathTraversalError } from '$lib/server/storage/VaultPathGuard';

export async function GET({ url }: { url: URL }) {
	const assetPath = url.searchParams.get('path');
	if (!assetPath) {
		return json({ code: 'MISSING_PATH', message: 'Missing asset path parameter.' }, { status: 400 });
	}
	try {
		const { vaultService } = await getContainer();
		const asset = await vaultService.readAsset(assetPath);
		return new Response(new Uint8Array(asset.bytes), {
			status: 200,
			headers: {
				'content-type': asset.mimeType,
				'x-content-type-options': 'nosniff',
				'cache-control': 'private, max-age=60'
			}
		});
	} catch (error) {
		if (error instanceof VaultAssetForbiddenError || error instanceof VaultPathTraversalError) {
			return json({ code: 'ASSET_FORBIDDEN', message: error.message }, { status: 403 });
		}
		if (error instanceof VaultNotAccessibleError) {
			return json({ code: 'VAULT_UNAVAILABLE', message: error.message }, { status: 409 });
		}
		if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
			return json({ code: 'ASSET_NOT_FOUND', message: 'Vault asset not found.' }, { status: 404 });
		}
		throw error;
	}
}
