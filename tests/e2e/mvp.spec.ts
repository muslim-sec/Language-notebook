import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const PORT = 4198;
const BASE_URL = `http://127.0.0.1:${PORT}`;

let serverProc: ChildProcess | undefined;
let workDir = '';
let vaultDir = '';

test.beforeAll(async () => {
	workDir = await mkdtemp(join(tmpdir(), 'ln-pw-e2e-'));
	vaultDir = join(workDir, 'ObsidianVault');
	await mkdir(vaultDir, { recursive: true });
	const dbPath = join(workDir, 'e2e.db');

	serverProc = spawn(process.execPath, ['--no-warnings', 'build/index.js'], {
		cwd: process.cwd(),
		env: {
			...process.env,
			HOST: '127.0.0.1',
			PORT: String(PORT),
			ORIGIN: BASE_URL,
			LANGUAGE_NOTEBOOK_DB_PATH: dbPath,
			LANGUAGE_NOTEBOOK_DISABLE_DEFAULT_SEED: 'true'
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

test('full MVP v1 browser journey: Vault, Kanban YAML, Quick-Add, FSRS keyboard review, Cmd+K Search, Tasks, Resources & Settings', async ({
	page
}) => {
	// 1. Connect Obsidian Vault & switch theme in Settings (M0 + M1 + M5)
	await page.goto(`${BASE_URL}/settings`);
	await page.getByPlaceholder('/Users/mac/Obsidian/Languages').fill(vaultDir);
	await page.getByRole('button', { name: 'Save & Index Vault' }).click();
	await expect(page.getByText(/Connected Obsidian vault/i)).toBeVisible();

	await page.getByRole('button', { name: /Deep Cocoa/i }).click();
	await expect(page.locator('.app-root')).toHaveAttribute('data-theme', 'cocoa-dark');
	await page.reload();
	await expect(page.locator('.app-root')).toHaveAttribute('data-theme', 'cocoa-dark');

	// 2. Create Russian language workspace via Dashboard UI (M1)
	await page.goto(BASE_URL);
	await page.getByRole('button', { name: 'Add language' }).click();
	await page.getByLabel('Language Name').fill('Russian');
	await page.getByLabel('Native Name').fill('Русский');
	await page.getByRole('button', { name: 'Create Language' }).click();
	await expect(page.getByRole('heading', { name: 'Russian' })).toBeVisible();

	// 3. Grammar Cards Gallery (auto-provisioned Alphabet + Slang & Insults) & create Grammar Lesson (M2 + P10)
	await page.goto(`${BASE_URL}/languages/russian/grammar`);
	await expect(page.locator('.grammar-gallery-grid')).toContainText('Alphabet and Pronunciation');
	await expect(page.locator('.grammar-gallery-grid')).toContainText('Slang and Insults');

	await page.getByRole('button', { name: 'New lesson', exact: true }).click();
	await page.getByPlaceholder('01 Russian Alphabet').fill('01 Accusative Case');
	await page.getByRole('button', { name: 'Create .md File' }).click();
	await expect(page.locator('.grammar-gallery-grid').getByRole('button', { name: /01 Accusative Case/i })).toBeVisible();

	// Quick-edit Markdown body to add Arabic + Russian sentence for Quick-Add
	await page.locator('.doc-sheet').getByRole('button', { name: 'Edit', exact: true }).click();
	const editor = page.locator('.quick-editor textarea');
	const existingText = await editor.inputValue();
	await editor.fill(`${existingText}\nЯ пью свежее молоко утром. الحليب طازج.\n`);
	await page.locator('.doc-sheet').getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.locator('.markdown-prose')).toContainText('молоко');

	// Move lesson to 'done' on the dedicated Plan Kanban tab -> verify post-Done prompt + reload persistence + disk YAML
	await page.goto(`${BASE_URL}/languages/russian/plan`);
	await page.getByRole('button', { name: /01 Accusative Case/i }).click();
	await page.getByLabel('Lesson Kanban stage').selectOption('done');
	await expect(page.getByText(/Completed "01 Accusative Case"/i)).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: /01 Accusative Case/i }).click();
	await expect(page.getByLabel('Lesson Kanban stage')).toHaveValue('done');

	const grammarEntries = await readdir(join(vaultDir, 'Russian', 'Grammar'), { recursive: true });
	const lessonFile = grammarEntries.find((entry) => entry.toLowerCase().includes('accusative') && entry.endsWith('.md'));
	expect(lessonFile).toBeTruthy();
	const diskLesson = await readFile(join(vaultDir, 'Russian', 'Grammar', lessonFile!), 'utf8');
	expect(diskLesson).toContain('status: done');
	expect(diskLesson).toContain('Я пью свежее молоко утром.');

	// 4. Quick-Add Vocabulary from Markdown Preview word selection inside Grammar Cards view (M3)
	await page.goto(`${BASE_URL}/languages/russian/grammar`);
	await page.locator('.grammar-gallery-grid').getByRole('button', { name: /01 Accusative Case/i }).click();
	await expect(page.locator('.markdown-prose')).toContainText('молоко');
	await page.locator('.markdown-prose').evaluate((el) => {
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		let node: Node | null;
		while ((node = walker.nextNode())) {
			const idx = node.textContent?.indexOf('молоко') ?? -1;
			if (idx !== -1) {
				const range = document.createRange();
				range.setStart(node, idx);
				range.setEnd(node, idx + 'молоко'.length);
				const sel = window.getSelection();
				sel?.removeAllRanges();
				sel?.addRange(range);
				el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
				break;
			}
		}
	});

	await page.getByRole('button', { name: /Add to Vocabulary/i }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.getByPlaceholder('milk / translation').fill('milk');
	await page.getByRole('button', { name: 'Save to Vocabulary' }).click();
	await expect(page.getByRole('dialog')).not.toBeVisible();

	// Verify saved word in Vocabulary tab
	await page.goto(`${BASE_URL}/languages/russian/vocabulary`);
	await expect(page.locator('table')).toContainText('молоко');
	await expect(page.locator('table')).toContainText('milk');

	// 5. Keyboard-only FSRS Flashcards review (Space -> reveal, 3 -> Good) (M4)
	await page.goto(`${BASE_URL}/languages/russian/flashcards`);
	await expect(page.locator('.flashcard h3')).toContainText('молоко');
	await page.keyboard.press('Space');
	await expect(page.locator('.answer-meaning')).toContainText('milk');
	await page.keyboard.press('3');
	await expect(page.getByText(/Rated "молоко" as good/i)).toBeVisible();

	// 6. Global Search Command Palette (Cmd/Ctrl+K) matching Cyrillic across FTS5 & Vocab (M4)
	await page.keyboard.press('Control+k');
	const searchInput = page.getByLabel('Search Language Notebook');
	await expect(searchInput).toBeVisible();
	await searchInput.fill('молоко');
	await expect(page.getByRole('listbox')).toContainText('01 Accusative Case');
	await expect(page.getByRole('listbox')).toContainText('milk');
	await page.keyboard.press('Escape');

	// 7. Sticky Note on Overview, Task on Tasks tab, Resource on Resources Shelf & Brain Backup (M5)
	await page.goto(`${BASE_URL}/languages/russian`);
	await page.getByRole('button', { name: '+ Sticky Note' }).click();
	await page.getByPlaceholder('Accusative endings tip').fill('Daily motto');
	await page.getByRole('button', { name: 'Pin Note' }).click();
	await expect(page.getByText('Daily motto')).toBeVisible();

	await page.goto(`${BASE_URL}/languages/russian/tasks`);
	await page.getByPlaceholder('Review 20 Russian flashcards').fill('Listen to Russian podcast');
	await page.getByRole('button', { name: 'Add Task' }).click();
	await expect(page.getByText('Listen to Russian podcast')).toBeVisible();

	await page.goto(`${BASE_URL}/languages/russian/resources`);
	await page.getByPlaceholder('Russian with Max').fill('Russian with Max');
	await page.getByPlaceholder('https://www.youtube.com/...').fill('https://www.youtube.com/@RussianWithMax');
	await page.getByRole('button', { name: 'Add to Shelf' }).click();
	await expect(page.getByRole('link', { name: /Russian with Max/i })).toBeVisible();

	// Verify Download My Brain JSON backup endpoint
	const backupRes = await page.request.get(`${BASE_URL}/api/backup/export?format=json`);
	expect(backupRes.status()).toBe(200);
	const backupJson = await backupRes.json();
	expect(backupJson.version).toBe(1);
	expect(backupJson.tables.languages.length).toBe(1);
	expect(backupJson.tables.vocabularyItems.length).toBe(1);
	expect(backupJson.tables.reviewLogs.length).toBe(1);
	expect(backupJson.tables.resources.length).toBe(1);
	expect(backupJson.tables.stickyNotes.length).toBe(1);
});
