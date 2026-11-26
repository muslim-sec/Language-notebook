import { patchGlobalSettings } from '$lib/client/api/settings';
import type { GlobalAppearanceSettings } from '$lib/shared/contracts';
import type { GlobalAppearancePatch } from '$lib/shared/schemas';

export const SETTINGS_CONTEXT_KEY = Symbol('language-notebook.settings');

/** Encapsulates reactive global appearance settings with optimistic updates and persistence. */
export class SettingsState {
	#settings = $state<GlobalAppearanceSettings>({
		theme: 'parchment',
		accent: 'rose',
		globalFont: 'monospace',
		decorativeHandwriting: false,
		fontSizePx: 15,
		ruledPaper: false
	});
	#saving = $state(false);
	#error = $state<string | null>(null);
	#savedNotice = $state<string | null>(null);

	constructor(initial: GlobalAppearanceSettings) {
		this.#settings = { ...initial };
	}

	get current(): GlobalAppearanceSettings {
		return this.#settings;
	}

	get isSaving(): boolean {
		return this.#saving;
	}

	get error(): string | null {
		return this.#error;
	}

	get savedNotice(): string | null {
		return this.#savedNotice;
	}

	hydrate(next: GlobalAppearanceSettings): void {
		this.#settings = { ...next };
	}

	async update(patch: GlobalAppearancePatch): Promise<void> {
		const previous = { ...this.#settings };
		this.#settings = { ...this.#settings, ...patch };
		this.#saving = true;
		this.#error = null;
		this.#savedNotice = null;
		try {
			const persisted = await patchGlobalSettings(patch);
			this.#settings = persisted;
			this.#savedNotice = 'Saved to local SQLite';
		} catch (error) {
			this.#settings = previous;
			this.#error = error instanceof Error ? error.message : 'Unable to save settings.';
		} finally {
			this.#saving = false;
		}
	}
}
