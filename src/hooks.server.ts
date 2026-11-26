import type { Handle } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';

const mutationMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function normalizeAddress(address: string): string {
	return address.startsWith('::ffff:') ? address.slice(7) : address;
}

export function isLoopback(address: string): boolean {
	const normalized = normalizeAddress(address);
	return normalized === '127.0.0.1' || normalized === '::1';
}

export const handle: Handle = async ({ event, resolve }) => {
	await getContainer();
	const remoteReadOnly = !isLoopback(event.getClientAddress());
	event.locals.isRemoteReadOnly = remoteReadOnly;

	if (remoteReadOnly && mutationMethods.has(event.request.method)) {
		return new Response(JSON.stringify({ code: 'REMOTE_READ_ONLY', message: 'This server allows read-only access from remote devices.' }), {
			status: 403,
			headers: { 'content-type': 'application/json; charset=utf-8' }
		});
	}

	return resolve(event);
};
