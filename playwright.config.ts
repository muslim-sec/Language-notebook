import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const cachedHeadlessShell = join(
	homedir(),
	'Library',
	'Caches',
	'ms-playwright',
	'chromium_headless_shell-1234',
	'chrome-headless-shell-mac-arm64',
	'chrome-headless-shell'
);

export default defineConfig({
	testDir: './tests/e2e',
	timeout: 45_000,
	retries: 0,
	workers: 1,
	use: {
		headless: true,
		launchOptions: existsSync(cachedHeadlessShell) ? { executablePath: cachedHeadlessShell } : undefined
	}
});
