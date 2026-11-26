<script lang="ts">
	const samples = [
		{ name: 'Russian', native: 'Русский', level: 'A1', accent: 'rose' },
		{ name: 'Arabic', native: 'العربية', level: 'A1', accent: 'sage' },
		{ name: 'Japanese', native: '日本語', level: 'A1', accent: 'cobalt' }
	];
</script>

<main class="shell">
	<aside class="sidebar" aria-label="Primary navigation">
		<a class="brand" href="/">Language<br />Notebook</a>
		<nav>
			<a class="active" href="/">Dashboard</a>
			<a href="/calendar">Calendar</a>
			<a href="/settings">Settings</a>
		</nav>
		<p class="sidebar-note">Your notes stay yours.<br />Local-first by design.</p>
	</aside>

	<section class="workspace">
		<header class="page-header">
			<div>
				<p class="eyebrow">Thursday, November 26</p>
				<h1>Good afternoon.</h1>
				<p class="lede">A quiet place for the languages you are building.</p>
			</div>
			<a class="button" href="/settings">Set up your vault</a>
		</header>

		<section class="study-card" aria-labelledby="study-next-title">
			<div>
				<p class="eyebrow">Study next</p>
				<h2 id="study-next-title">Add your first language</h2>
				<p>Connect an Obsidian folder when you are ready. Nothing is read or written until you choose it.</p>
			</div>
			<span class="count">0 due</span>
		</section>

		<section aria-labelledby="languages-title">
			<div class="section-heading">
				<div>
					<p class="eyebrow">Your collection</p>
					<h2 id="languages-title">Languages</h2>
				</div>
				<span class="quiet-label">Ready for your vault</span>
			</div>
			<div class="language-grid">
				{#each samples as language}
					<article class:rose={language.accent === 'rose'} class:sage={language.accent === 'sage'} class:cobalt={language.accent === 'cobalt'} class="language-card">
						<p class="card-level">{language.level}</p>
						<h3>{language.name}</h3>
						<p class="native" dir="auto">{language.native}</p>
						<span>Workspace coming next</span>
					</article>
				{/each}
			</div>
		</section>
	</section>
</main>
