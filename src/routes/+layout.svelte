<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>The Book of Secret Knowledge</title>
	<link rel="icon" href={favicon} />
	<meta name="description" content="A premium searchable dashboard for the book of secret knowledge - a collection of lists, manuals, cheatsheets, one-liners, and tools." />
</svelte:head>

<div class="bg-gradient-mesh"></div>
<div class="app-container">
	{@render children()}
</div>
