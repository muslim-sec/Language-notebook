<script lang="ts">
	let {
		text,
		speechLang,
		audioPath = null
	}: {
		text: string;
		speechLang: string;
		audioPath?: string | null;
	} = $props();

	let playing = $state(false);
	let unsupported = $state(false);

	function play(rate = 1.0): void {
		if (typeof window === 'undefined') return;
		unsupported = false;

		if (audioPath) {
			const audio = new Audio(`/api/vault/asset?path=${encodeURIComponent(audioPath)}`);
			audio.playbackRate = rate;
			playing = true;
			audio.onended = () => (playing = false);
			audio.onerror = () => (playing = false);
			void audio.play().catch(() => (playing = false));
			return;
		}

		if (!('speechSynthesis' in window)) {
			unsupported = true;
			return;
		}

		try {
			window.speechSynthesis.cancel();
			const utterance = new SpeechSynthesisUtterance(text);
			utterance.lang = speechLang;
			utterance.rate = rate;
			const voices = window.speechSynthesis.getVoices();
			const prefix = speechLang.split('-')[0]?.toLowerCase() ?? '';
			const match =
				voices.find((v) => v.lang.toLowerCase() === speechLang.toLowerCase()) ??
				voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
			if (match) utterance.voice = match;
			playing = true;
			utterance.onend = () => (playing = false);
			utterance.onerror = () => (playing = false);
			window.speechSynthesis.speak(utterance);
		} catch {
			playing = false;
			unsupported = true;
		}
	}
</script>

<span class="audio-controls">
	<button
		type="button"
		class="audio-btn"
		aria-label={`Play pronunciation of ${text}`}
		title={audioPath ? 'Play attached audio clip' : `Speak (${speechLang})`}
		onclick={() => play(1.0)}
	>
		{playing ? 'Playing' : audioPath ? 'Clip' : 'Play'}
	</button>
	<button
		type="button"
		class="audio-btn slow"
		aria-label={`Play slowly: ${text}`}
		title="Slow playback (0.75x)"
		onclick={() => play(0.75)}
	>
		0.75x
	</button>
	{#if unsupported}
		<small class="audio-note">No TTS</small>
	{/if}
</span>
