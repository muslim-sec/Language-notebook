<script lang="ts">
	import '../app.css';
	let { children } = $props();
</script>

<svelte:head>
	<title>Language Notebook</title>
	<meta name="description" content="A private, local-first workspace for language study." />
</svelte:head>

{@render children()}
