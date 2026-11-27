import { describe, expect, it } from 'vitest';
import { handle, isLoopback, normalizeAddress } from '../src/hooks.server';

describe('loopback address handling & LAN read-only guard', () => {
	it('normalizes IPv4-mapped IPv6 addresses', () => {
		expect(normalizeAddress('::ffff:127.0.0.1')).toBe('127.0.0.1');
	});

	it('allows only loopback write clients', () => {
		expect(isLoopback('127.0.0.1')).toBe(true);
		expect(isLoopback('::1')).toBe(true);
		expect(isLoopback('::ffff:127.0.0.1')).toBe(true);
		expect(isLoopback('192.168.1.20')).toBe(false);
		expect(isLoopback('100.88.10.5')).toBe(false);
	});

	it('blocks non-loopback mutating HTTP requests with 403 (even with spoofed X-Forwarded-For) while allowing GET read-only preview', async () => {
		const remoteLocals = { isRemoteReadOnly: false };
		const postEvent = {
			getClientAddress: () => '192.168.1.42',
			request: new Request('http://127.0.0.1:3000/api/vault/docs/doc-1', {
				method: 'PUT',
				headers: {
					'x-forwarded-for': '127.0.0.1',
					'x-real-ip': '127.0.0.1'
				}
			}),
			locals: remoteLocals
		};

		const blocked = await handle({
			event: postEvent as never,
			resolve: async () => new Response('should not reach controller', { status: 200 })
		});
		expect(blocked.status).toBe(403);
		expect(remoteLocals.isRemoteReadOnly).toBe(true);
		expect(await blocked.json()).toMatchObject({ code: 'REMOTE_READ_ONLY' });

		const getEvent = {
			getClientAddress: () => '100.88.10.5',
			request: new Request('http://100.88.10.5:3000/languages/russian/notes', { method: 'GET' }),
			locals: { isRemoteReadOnly: false }
		};
		const allowed = await handle({
			event: getEvent as never,
			resolve: async () => new Response('ok', { status: 200 })
		});
		expect(allowed.status).toBe(200);
		expect(getEvent.locals.isRemoteReadOnly).toBe(true);
	});
});
