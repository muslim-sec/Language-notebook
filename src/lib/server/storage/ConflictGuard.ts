import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';

export class VaultConflictError extends Error {
	constructor(
		public readonly diskContent: string,
		public readonly diskSha256: string,
		public readonly diskMtimeMs: number
	) {
		super('This Markdown file was modified externally (for example in Obsidian) since you opened it.');
	}
}

export function computeSha256(content: string): string {
	return createHash('sha256').update(content, 'utf8').digest('hex');
}

type SelfWriteEntry = {
	sha256: string;
	expiresAt: number;
};

/** Guards Markdown writes against external Obsidian edits and suppresses self-write watcher echoes. */
export class ConflictGuard {
	readonly #selfWrites = new Map<string, SelfWriteEntry>();
	readonly #ttlMs: number;

	constructor(ttlMs = 2500) {
		this.#ttlMs = ttlMs;
	}

	recordSelfWrite(relativePath: string, sha256: string): void {
		this.#pruneExpired();
		this.#selfWrites.set(relativePath, { sha256, expiresAt: Date.now() + this.#ttlMs });
	}

	consumeSelfWrite(relativePath: string, diskSha256: string): boolean {
		this.#pruneExpired();
		const entry = this.#selfWrites.get(relativePath);
		if (!entry || entry.sha256 !== diskSha256) return false;
		this.#selfWrites.delete(relativePath);
		return true;
	}

	async verifyUnchanged(absolutePath: string, baseSha256: string, baseMtimeMs: number): Promise<void> {
		const [fileStats, diskContent] = await Promise.all([stat(absolutePath), readFile(absolutePath, 'utf8')]);
		const diskSha256 = computeSha256(diskContent);
		const diskMtimeMs = Math.trunc(fileStats.mtimeMs);
		if (diskSha256 !== baseSha256 || (baseMtimeMs > 0 && Math.abs(diskMtimeMs - baseMtimeMs) > 5 && diskSha256 !== baseSha256)) {
			throw new VaultConflictError(diskContent, diskSha256, diskMtimeMs);
		}
	}

	#pruneExpired(): void {
		const now = Date.now();
		for (const [key, entry] of this.#selfWrites) {
			if (entry.expiresAt <= now) {
				this.#selfWrites.delete(key);
			}
		}
	}
}
