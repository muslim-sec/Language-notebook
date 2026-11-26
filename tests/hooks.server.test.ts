import { describe, expect, it } from 'vitest';
import { isLoopback, normalizeAddress } from '../src/hooks.server';

describe('loopback address handling', () => {
	it('normalizes IPv4-mapped IPv6 addresses', () => {
		expect(normalizeAddress('::ffff:127.0.0.1')).toBe('127.0.0.1');
	});

	it('allows only loopback write clients', () => {
		expect(isLoopback('127.0.0.1')).toBe(true);
		expect(isLoopback('::1')).toBe(true);
		expect(isLoopback('192.168.1.20')).toBe(false);
	});
});
