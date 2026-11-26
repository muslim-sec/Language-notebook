import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, relative, resolve, sep } from 'node:path';

export class VaultPathTraversalError extends Error {
	constructor(message = 'Path escapes the configured Obsidian vault root.') {
		super(message);
	}
}

export class VaultNotAccessibleError extends Error {
	constructor(message = 'Configured Obsidian vault folder is not accessible.') {
		super(message);
	}
}

/** Enforces canonical filesystem containment inside a configured Obsidian vault root. */
export class VaultPathGuard {
	#canonicalRoot: string | null = null;
	#configuredRoot: string | null = null;

	get configuredRoot(): string | null {
		return this.#configuredRoot;
	}

	async setRoot(rootPath: string | null): Promise<string | null> {
		if (!rootPath) {
			this.#configuredRoot = null;
			this.#canonicalRoot = null;
			return null;
		}
		try {
			const canonical = await realpath(rootPath);
			this.#configuredRoot = rootPath;
			this.#canonicalRoot = canonical;
			return canonical;
		} catch {
			this.#configuredRoot = rootPath;
			this.#canonicalRoot = null;
			throw new VaultNotAccessibleError(`Vault folder does not exist or cannot be read: ${rootPath}`);
		}
	}

	async getCanonicalRoot(): Promise<string> {
		if (this.#canonicalRoot) return this.#canonicalRoot;
		if (!this.#configuredRoot) {
			throw new VaultNotAccessibleError('No Obsidian vault folder is configured.');
		}
		return (await this.setRoot(this.#configuredRoot))!;
	}

	#assertInside(canonicalRoot: string, candidateRealPath: string): void {
		const isContained =
			candidateRealPath === canonicalRoot || candidateRealPath.startsWith(`${canonicalRoot}${sep}`);
		if (!isContained) {
			throw new VaultPathTraversalError();
		}
	}

	#sanitizeRelativeInput(relativePath: string): string {
		if (!relativePath || relativePath.includes('\0')) {
			throw new VaultPathTraversalError('Invalid empty or null-byte path.');
		}
		const normalized = normalize(relativePath.replaceAll('\\', '/'));
		if (isAbsolute(normalized) || normalized === '..' || normalized.startsWith(`..${sep}`) || normalized.startsWith('../')) {
			throw new VaultPathTraversalError();
		}
		return normalized;
	}

	/** Resolves an existing file or directory strictly inside the canonical vault root (defeating symlinks and ../). */
	async resolveExisting(relativePath: string): Promise<{ absolutePath: string; relativePath: string }> {
		const root = await this.getCanonicalRoot();
		const safeRel = this.#sanitizeRelativeInput(relativePath);
		const candidate = resolve(root, safeRel);
		const realTarget = await realpath(candidate);
		this.#assertInside(root, realTarget);
		return {
			absolutePath: realTarget,
			relativePath: relative(root, realTarget).replaceAll('\\', '/')
		};
	}

	/** Resolves a target path for creation where the parent directory exists inside the canonical vault root. */
	async resolveForCreate(relativePath: string): Promise<{ absolutePath: string; relativePath: string }> {
		const root = await this.getCanonicalRoot();
		const safeRel = this.#sanitizeRelativeInput(relativePath);
		const candidate = resolve(root, safeRel);
		const parentDir = dirname(candidate);
		const realParent = await realpath(parentDir);
		this.#assertInside(root, realParent);
		const finalPath = resolve(realParent, candidate.slice(parentDir.length + 1));
		this.#assertInside(root, finalPath);
		return {
			absolutePath: finalPath,
			relativePath: relative(root, finalPath).replaceAll('\\', '/')
		};
	}
}
