<script lang="ts">
	import LanguageWorkspace from '$lib/client/ui/LanguageWorkspace.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<LanguageWorkspace
	language={data.language}
	documents={data.documents}
	vaultStatus={data.vaultStatus}
	languageOverride={data.languageOverride}
	isRemoteReadOnly={data.isRemoteReadOnly}
	section="overview"
/>
