import type { VaultSseEvent } from '$lib/shared/contracts';

type VaultEventListener = (event: VaultSseEvent) => void;

/** Lightweight in-process pub/sub bus broadcasting live Obsidian vault updates to SSE subscribers. */
export class VaultEventBus {
	readonly #listeners = new Set<VaultEventListener>();

	subscribe(listener: VaultEventListener): () => void {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	emit(event: VaultSseEvent): void {
		for (const listener of this.#listeners) {
			try {
				listener(event);
			} catch {
				// Isolate broken subscriber callbacks from other active tabs.
			}
		}
	}

	get subscriberCount(): number {
		return this.#listeners.size;
	}
}
