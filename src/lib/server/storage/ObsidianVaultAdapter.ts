import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import type { VaultDocType } from '$lib/shared/contracts';
import { ConflictGuard, computeSha256 } from './ConflictGuard';
import { parseMarkdownDocument, type ParsedFrontmatter } from './FrontmatterParser';
import { VaultPathGuard } from './VaultPathGuard';

const IGNORED_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules']);

const ALLOWED_ASSET_MIME_TYPES: Record<string, string> = {
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.mp3': 'audio/mpeg',
	'.wav': 'audio/wav',
	'.ogg': 'audio/ogg',
	'.m4a': 'audio/mp4'
};

export class VaultAssetForbiddenError extends Error {
	constructor(message = 'This file type is not permitted for inline vault asset serving.') {
		super(message);
	}
}

export type DiskMarkdownSnapshot = {
	relativePath: string;
	absolutePath: string;
	rawContent: string;
	bodyMarkdown: string;
	frontmatter: ParsedFrontmatter;
	sha256: string;
	mtimeMs: number;
};

export type AssetFileResult = {
	bytes: Buffer;
	mimeType: string;
	relativePath: string;
};

const LANGUAGE_SUBFOLDERS = ['Grammar', 'Notes', 'Reading', 'Writing/Essays', 'Writing/Thoughts', '_attachments'] as const;

export function inferDocTypeFromPath(relativePath: string): VaultDocType {
	const segments = relativePath.toLowerCase().split('/');
	if (segments.includes('grammar')) return 'grammar';
	if (segments.includes('reading')) return 'reading';
	if (segments.includes('essays')) return 'essay';
	if (segments.includes('thoughts')) return 'thought';
	if (segments.includes('writing')) return 'essay';
	return 'note';
}

export function inferLanguageSlugFromPath(relativePath: string): string | null {
	const first = relativePath.split('/')[0]?.trim().toLowerCase();
	if (!first || first.endsWith('.md')) return null;
	return first.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || null;
}

export function folderForDocType(languageFolder: string, docType: VaultDocType, level?: string | null): string {
	switch (docType) {
		case 'grammar':
			return level ? `${languageFolder}/Grammar/${level}` : `${languageFolder}/Grammar`;
		case 'reading':
			return `${languageFolder}/Reading`;
		case 'essay':
			return `${languageFolder}/Writing/Essays`;
		case 'thought':
			return `${languageFolder}/Writing/Thoughts`;
		case 'note':
		default:
			return `${languageFolder}/Notes`;
	}
}

/** Local macOS/PC filesystem adapter over an Obsidian vault with path safety, atomic writes, and live watching. */
export class ObsidianVaultAdapter {
	readonly pathGuard: VaultPathGuard;
	readonly conflictGuard: ConflictGuard;
	#watcher: FSWatcher | null = null;
	#assetIndex = new Map<string, string[]>();

	constructor(pathGuard = new VaultPathGuard(), conflictGuard = new ConflictGuard()) {
		this.pathGuard = pathGuard;
		this.conflictGuard = conflictGuard;
	}

	async ensureStarterVaultDir(rootPath: string): Promise<void> {
		await mkdir(rootPath, { recursive: true });
	}

	async setVaultRoot(rootPath: string | null): Promise<string | null> {
		await this.stopWatching();
		this.#assetIndex.clear();
		return this.pathGuard.setRoot(rootPath);
	}

	async ensureLanguageFolders(languageFolderName: string): Promise<void> {
		const root = await this.pathGuard.getCanonicalRoot();
		const safeFolder = languageFolderName.replace(/[\\/]/g, '').trim();
		if (!safeFolder || safeFolder === '.' || safeFolder === '..') return;
		for (const sub of LANGUAGE_SUBFOLDERS) {
			await mkdir(join(root, safeFolder, sub), { recursive: true });
		}
	}

	async scanVault(): Promise<{ markdownFiles: string[]; assetCount: number }> {
		const root = await this.pathGuard.getCanonicalRoot();
		const markdownFiles: string[] = [];
		const nextAssets = new Map<string, string[]>();

		const walk = async (currentDir: string): Promise<void> => {
			const entries = await readdir(currentDir, { withFileTypes: true });
			for (const entry of entries) {
				if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) continue;
				const fullPath = join(currentDir, entry.name);
				if (entry.isDirectory()) {
					await walk(fullPath);
					continue;
				}
				if (!entry.isFile()) continue;
				const relPath = relative(root, fullPath).replaceAll('\\', '/');
				const ext = extname(entry.name).toLowerCase();
				if (ext === '.md') {
					markdownFiles.push(relPath);
				} else if (ext in ALLOWED_ASSET_MIME_TYPES) {
					const key = entry.name.toLowerCase();
					const list = nextAssets.get(key) ?? [];
					list.push(relPath);
					nextAssets.set(key, list);
				}
			}
		};

		await walk(root);
		this.#assetIndex = nextAssets;
		markdownFiles.sort();
		return { markdownFiles, assetCount: nextAssets.size };
	}

	resolveEmbedAssetPath(target: string, docRelativePath?: string): string | null {
		const clean = target.trim().replaceAll('\\', '/');
		if (!clean || /^(https?:|data:)/i.test(clean)) return null;

		const ext = extname(clean).toLowerCase();
		if (ext && !(ext in ALLOWED_ASSET_MIME_TYPES)) return null;

		// Direct path inside vault
		if (clean.includes('/')) {
			const baseDir = docRelativePath ? dirname(docRelativePath) : '';
			const joined = clean.startsWith('./') || clean.startsWith('../')
				? join(baseDir === '.' ? '' : baseDir, clean).replaceAll('\\', '/')
				: clean;
			return `/api/vault/asset?path=${encodeURIComponent(joined)}`;
		}

		// Basename match (Obsidian ![[chart.png]] style): prefer same language folder
		const candidates = this.#assetIndex.get(basename(clean).toLowerCase());
		if (!candidates?.length) {
			return `/api/vault/asset?path=${encodeURIComponent(clean)}`;
		}
		const docLang = docRelativePath?.split('/')[0]?.toLowerCase();
		const preferred =
			(docLang ? candidates.find((item) => item.split('/')[0]?.toLowerCase() === docLang) : undefined) ??
			candidates[0];
		return `/api/vault/asset?path=${encodeURIComponent(preferred!)}`;
	}

	async readMarkdownFile(relativePath: string): Promise<DiskMarkdownSnapshot> {
		const resolved = await this.pathGuard.resolveExisting(relativePath);
		const [fileStats, rawContent] = await Promise.all([
			stat(resolved.absolutePath),
			readFile(resolved.absolutePath, 'utf8')
		]);
		const parsed = parseMarkdownDocument(rawContent);
		return {
			relativePath: resolved.relativePath,
			absolutePath: resolved.absolutePath,
			rawContent,
			bodyMarkdown: parsed.body,
			frontmatter: parsed.frontmatter,
			sha256: computeSha256(rawContent),
			mtimeMs: Math.trunc(fileStats.mtimeMs)
		};
	}

	async createMarkdownFile(relativePath: string, content: string): Promise<DiskMarkdownSnapshot> {
		const root = await this.pathGuard.getCanonicalRoot();
		const parentDir = dirname(join(root, relativePath));
		await mkdir(parentDir, { recursive: true });
		const resolved = await this.pathGuard.resolveForCreate(relativePath);
		await this.#writeAtomic(resolved.absolutePath, resolved.relativePath, content);
		return this.readMarkdownFile(resolved.relativePath);
	}

	async saveMarkdownFile(
		relativePath: string,
		content: string,
		guard?: { baseSha256: string; baseMtimeMs: number; forceOverwrite?: boolean }
	): Promise<DiskMarkdownSnapshot> {
		const resolved = await this.pathGuard.resolveExisting(relativePath);
		if (guard && !guard.forceOverwrite) {
			await this.conflictGuard.verifyUnchanged(resolved.absolutePath, guard.baseSha256, guard.baseMtimeMs);
		}
		await this.#writeAtomic(resolved.absolutePath, resolved.relativePath, content);
		return this.readMarkdownFile(resolved.relativePath);
	}

	async readAllowedAsset(relativePath: string): Promise<AssetFileResult> {
		const ext = extname(relativePath).toLowerCase();
		const mimeType = ALLOWED_ASSET_MIME_TYPES[ext];
		if (!mimeType) {
			throw new VaultAssetForbiddenError(`Extension "${ext || '(none)'}" is blocked for inline asset serving.`);
		}
		const resolved = await this.pathGuard.resolveExisting(relativePath);
		const bytes = await readFile(resolved.absolutePath);
		return { bytes, mimeType, relativePath: resolved.relativePath };
	}

	async startWatching(callbacks: {
		onUpsert: (relativePath: string) => Promise<void> | void;
		onDelete: (relativePath: string) => Promise<void> | void;
	}): Promise<void> {
		await this.stopWatching();
		const root = await this.pathGuard.getCanonicalRoot();

		const watcher = chokidar.watch(root, {
			ignoreInitial: true,
			ignored: (targetPath: string) => {
				const name = basename(targetPath);
				return name.startsWith('.') || IGNORED_DIRS.has(name);
			},
			awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 }
		});

		const handleUpsert = async (absolutePath: string) => {
			const relPath = relative(root, absolutePath).replaceAll('\\', '/');
			const ext = extname(relPath).toLowerCase();
			if (ext in ALLOWED_ASSET_MIME_TYPES) {
				const key = basename(relPath).toLowerCase();
				const existing = this.#assetIndex.get(key) ?? [];
				if (!existing.includes(relPath)) this.#assetIndex.set(key, [...existing, relPath]);
				return;
			}
			if (ext !== '.md') return;
			try {
				const content = await readFile(absolutePath, 'utf8');
				if (this.conflictGuard.consumeSelfWrite(relPath, computeSha256(content))) {
					return;
				}
				await callbacks.onUpsert(relPath);
			} catch {
				// File may have been moved/deleted mid-event; unlink handler will reconcile.
			}
		};

		const handleDelete = async (absolutePath: string) => {
			const relPath = relative(root, absolutePath).replaceAll('\\', '/');
			if (extname(relPath).toLowerCase() !== '.md') return;
			await callbacks.onDelete(relPath);
		};

		watcher.on('add', (path) => void handleUpsert(path));
		watcher.on('change', (path) => void handleUpsert(path));
		watcher.on('unlink', (path) => void handleDelete(path));
		this.#watcher = watcher;
	}

	async writeAllowedAsset(relativePath: string, bytes: Uint8Array): Promise<string> {
		const ext = extname(relativePath).toLowerCase();
		if (!(ext in ALLOWED_ASSET_MIME_TYPES)) {
			throw new VaultAssetForbiddenError(`Asset extension "${ext || '(none)'}" is not permitted.`);
		}
		if (relativePath.includes('..') || relativePath.startsWith('/')) {
			throw new VaultAssetForbiddenError('Invalid asset path.');
		}
		const root = await this.pathGuard.getCanonicalRoot();
		await mkdir(dirname(join(root, relativePath)), { recursive: true });
		const resolved = await this.pathGuard.resolveForCreate(relativePath);
		const tmpPath = join(dirname(resolved.absolutePath), `.ln-asset-${randomUUID()}`);
		try {
			await writeFile(tmpPath, bytes);
			await rename(tmpPath, resolved.absolutePath);
		} catch (error) {
			await unlink(tmpPath).catch(() => undefined);
			throw error;
		}
		return resolved.relativePath;
	}

	async stopWatching(): Promise<void> {
		if (!this.#watcher) return;
		const active = this.#watcher;
		this.#watcher = null;
		await active.close();
	}

	async #writeAtomic(absolutePath: string, relativePath: string, content: string): Promise<void> {
		const tmpPath = join(dirname(absolutePath), `.ln-tmp-${randomUUID()}`);
		const sha = computeSha256(content);
		this.conflictGuard.recordSelfWrite(relativePath, sha);
		try {
			await writeFile(tmpPath, content, 'utf8');
			await rename(tmpPath, absolutePath);
		} catch (error) {
			await unlink(tmpPath).catch(() => undefined);
			throw error;
		}
	}
}
