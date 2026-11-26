import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async () => {
	const { vaultService } = await getContainer();
	return {
		vaultStatus: await vaultService.getStatus()
	};
};
