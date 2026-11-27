import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const PORT = 4199;
const BASE_URL = `http://127.0.0.1:${PORT}`;

let serverProc: ChildProcess | undefined;
let workDir = '';

test.beforeAll(async () => {
	workDir = await mkdtemp(join(tmpdir(), 'ln-pw-p8-'));
	const dbPath = join(workDir, 'default-seed.db');
	const starterVault = join(workDir, 'starter-vault');

	serverProc = spawn(process.execPath, ['--no-warnings', 'build/index.js'], {
		cwd: process.cwd(),
		env: {
			...process.env,
			HOST: '127.0.0.1',
			PORT: String(PORT),
			ORIGIN: BASE_URL,
			LANGUAGE_NOTEBOOK_DB_PATH: dbPath,
			LANGUAGE_NOTEBOOK_STARTER_VAULT_PATH: starterVault
		},
		stdio: ['ignore', 'pipe', 'pipe']
	});

	for (let i = 0; i < 50; i++) {
		try {
			const res = await fetch(`${BASE_URL}/api/vault/config`);
			if (res.ok) break;
		} catch {}
		await new Promise((r) => setTimeout(r, 150));
	}
});

test.afterAll(async () => {
	serverProc?.kill('SIGTERM');
	if (workDir) {
		await rm(workDir, { recursive: true, force: true });
	}
});

test('Phase 8: favicon serves 200, Languages is 2nd sidebar button, and default English demo workspace works out of the box', async ({
	page
}) => {
	// 1. Verify favicon endpoints return 200 with proper MIME types
	const svgRes = await page.request.get(`${BASE_URL}/favicon.svg`);
	expect(svgRes.status()).toBe(200);
	expect(svgRes.headers()['content-type']).toContain('image/svg+xml');

	const pngRes = await page.request.get(`${BASE_URL}/favicon.png`);
	expect(pngRes.status()).toBe(200);
	expect(pngRes.headers()['content-type']).toContain('image/png');

	// 2. Verify sidebar has Dashboard -> Languages (2nd) -> Calendar -> Settings
	await page.goto(BASE_URL);
	const navLinks = page.locator('aside.sidebar nav a');
	await expect(navLinks).toHaveText(['Dashboard', 'Languages', 'Calendar', 'Settings']);

	// 3. Navigate via Languages sidebar button to /languages and confirm default English workspace
	await navLinks.nth(1).click();
	await expect(page).toHaveURL(`${BASE_URL}/languages`);
	await expect(page.getByRole('heading', { name: 'Languages', level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'English' })).toBeVisible();

	// 4. Open English Overview and verify every major feature is pre-populated
	await page.getByRole('link', { name: /English/i }).first().click();
	await expect(page).toHaveURL(`${BASE_URL}/languages/english`);
	await expect(page.getByText('Daily British Listening Goal')).toBeVisible();

	// Workspace nav places Plan directly before Tasks
	const workspaceTabs = await page.locator('nav.workspace-nav a').allTextContents();
	expect(workspaceTabs.indexOf('Plan')).toBeGreaterThan(0);
	expect(workspaceTabs.indexOf('Tasks')).toBe(workspaceTabs.indexOf('Plan') + 1);

	// Grammar Cards Gallery view (includes Alphabet & Slang/Insults starter cards)
	await page.goto(`${BASE_URL}/languages/english/grammar`);
	await expect(page.locator('.grammar-gallery-grid')).toBeVisible();
	await expect(page.locator('.grammar-gallery-grid')).toContainText('Alphabet and Pronunciation');
	await expect(page.locator('.grammar-gallery-grid')).toContainText('Slang and Insults');
	await expect(page.locator('.grammar-gallery-grid')).toContainText('Listening and Reading with British Accent');

	// Dedicated Plan 5-stage Kanban + overdue pill
	await page.goto(`${BASE_URL}/languages/english/plan`);
	await expect(page.locator('.kanban')).toBeVisible();
	await expect(page.getByText('Listening and Reading with British Accent')).toBeVisible();
	await expect(page.locator('.overdue-pill')).toBeVisible();

	// 4 Idioms pre-populated
	await page.goto(`${BASE_URL}/languages/english/idioms`);
	await expect(page.locator('table')).toContainText('break the ice');
	await expect(page.locator('table')).toContainText('a piece of cake');
	await expect(page.locator('table')).toContainText('hit the nail on the head');
	await expect(page.locator('table')).toContainText('bite the bullet');

	// Flashcards ready to study immediately
	await page.goto(`${BASE_URL}/languages/english/flashcards`);
	await expect(page.locator('.flashcard')).toBeVisible();

	// Resources Shelf populated across all 3 columns
	await page.goto(`${BASE_URL}/languages/english/resources`);
	await expect(page.getByRole('link', { name: /BBC Learning English/i })).toBeVisible();
	await expect(page.getByRole('link', { name: /Cambridge Dictionary/i })).toBeVisible();
	await expect(page.getByRole('link', { name: /The Guardian/i })).toBeVisible();

	// 5. Phase 9: Per-Language Settings UI tab, persistence, live CSS propagation & independence from Global Settings
	await page.goto(`${BASE_URL}/languages/english/settings`);
	await expect(page.getByRole('heading', { name: /English Typography & Reading Direction/i })).toBeVisible();
	await page.getByLabel('English font family').selectOption('monospace');
	await page.getByLabel('English font size').fill('20');
	await page.getByLabel('English font weight').selectOption('600');
	await page.getByLabel('English line height').selectOption('1.8');
	await page.getByRole('button', { name: 'Save Typography Settings' }).click();
	await expect(page.getByText(/Saved English display settings/i)).toBeVisible();

	// Reload and confirm overrides persisted and propagated into workspace CSS custom properties
	await page.reload();
	await expect(page.getByLabel('English font family')).toHaveValue('monospace');
	await expect(page.getByLabel('English font weight')).toHaveValue('600');
	await expect(page.getByLabel('English line height')).toHaveValue('1.8');
	const workspaceStyle = await page.locator('main.language-workspace').getAttribute('style');
	expect(workspaceStyle).toContain('--lang-font-size: 20px');
	expect(workspaceStyle).toContain('--lang-font-weight: 600');
	expect(workspaceStyle).toContain('--lang-line-height: 1.8');

	// Verify Global Settings stayed independent (default 15px)
	const globalRes = await page.request.get(`${BASE_URL}/api/settings`);
	const globalJson = await globalRes.json();
	expect(globalJson.settings.fontSizePx).toBe(15);

	// Reset English overrides back to language defaults
	await page.getByRole('button', { name: 'Reset to Language Defaults' }).click();
	await expect(page.getByText(/Reset English typography to script defaults/i)).toBeVisible();
	await expect(page.getByLabel('English font family')).toHaveValue('');
});
