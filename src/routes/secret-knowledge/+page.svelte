<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import type { Category, SubCategory, ToolItem, CodeItem } from '$lib/parser';

  let { data }: { data: PageData } = $props();

  // State
  let activeCategoryIndex = $state(0);
  let searchQuery = $state('');
  let copiedId = $state<string | null>(null);
  let theme = $state('dark');

  onMount(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      theme = savedTheme;
    } else if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      theme = 'light';
    }
    document.documentElement.setAttribute('data-theme', theme);
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }

  // Computed stats
  const totalStats = $derived.by(() => {
    let tools = 0;
    let code = 0;
    data.categories.forEach((cat: Category) => {
      cat.subCategories.forEach((sub: SubCategory) => {
        sub.items.forEach((item) => {
          if ('url' in item) {
            tools++;
          } else {
            code++;
          }
        });
      });
    });
    return { tools, code };
  });

  // Active Category
  const activeCategory = $derived(data.categories[activeCategoryIndex] || null);

  // Search filter logic
  const searchResults = $derived.by(() => {
    if (!searchQuery.trim()) return null;
    const query = searchQuery.toLowerCase().trim();
    const matchedCategories: Category[] = [];

    data.categories.forEach((cat: Category) => {
      const matchedSubCats: SubCategory[] = [];

      cat.subCategories.forEach((sub: SubCategory) => {
        // Filter items
        const matchedItems = sub.items.filter((item) => {
          if ('url' in item) {
            // Tool item
            const tool = item as ToolItem;
            return (
              tool.name.toLowerCase().includes(query) ||
              tool.description.toLowerCase().includes(query) ||
              tool.url.toLowerCase().includes(query)
            );
          } else {
            // Code item
            const code = item as CodeItem;
            return (
              code.title.toLowerCase().includes(query) ||
              code.code.toLowerCase().includes(query) ||
              (code.description && code.description.toLowerCase().includes(query))
            );
          }
        });

        // Check if raw content matches
        const rawMatches = sub.type === 'raw' && sub.rawContent && sub.rawContent.toLowerCase().includes(query);

        if (matchedItems.length > 0 || rawMatches) {
          matchedSubCats.push({
            ...sub,
            items: matchedItems
          });
        }
      });

      if (matchedSubCats.length > 0) {
        matchedCategories.push({
          name: cat.name,
          subCategories: matchedSubCats
        });
      }
    });

    return matchedCategories;
  });

  // Mouse Glow Effect handler for cards
  function handleMouseMove(e: MouseEvent) {
    const card = e.currentTarget as HTMLElement;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x}px`);
    card.style.setProperty('--mouse-y', `${y}px`);
  }

  // Copy to clipboard helper
  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedId = id;
      setTimeout(() => {
        if (copiedId === id) copiedId = null;
      }, 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  }

  function clearSearch() {
    searchQuery = '';
  }
</script>

<!-- Header -->
<header>
  <div class="header-content">
    <div class="logo">
      📖 The Book of <span>Secret Knowledge</span>
    </div>

    <!-- Search Input -->
    <div class="search-wrapper">
      <svg class="search-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
      <input 
        type="text" 
        bind:value={searchQuery} 
        placeholder="Cari tools, trik, atau one-liners..." 
        class="search-input"
        id="search-input"
      />
    </div>

    <!-- Actions (Stats & Theme Toggle) -->
    <div style="display: flex; gap: 0.75rem; align-items: center;">
      <!-- Stats -->
      <div class="stats-badge">
        <span>🛠️ <strong>{totalStats.tools}</strong> Tools</span>
        <span>•</span>
        <span>💻 <strong>{totalStats.code}</strong> Snippets</span>
      </div>

      <a href="/logout" class="logout-btn">Logout</a>

      <!-- Theme Toggle Button -->
      <button class="theme-toggle-btn" onclick={toggleTheme} aria-label="Toggle Theme">
        {#if theme === 'dark'}
          <!-- Sun Icon -->
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
          </svg>
        {:else}
          <!-- Moon Icon -->
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
          </svg>
        {/if}
      </button>
    </div>
  </div>
</header>

<div class="main-layout">
  <!-- Sidebar -->
  {#if !searchQuery}
    <aside class="sidebar">
      <h3 class="sidebar-title">Kategori</h3>
      <ul class="sidebar-menu">
        {#each data.categories as category, i}
          <li class="sidebar-item">
            <button 
              class="sidebar-link" 
              class:active={activeCategoryIndex === i}
              onclick={() => { activeCategoryIndex = i; window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            >
              {category.name}
            </button>
          </li>
        {/each}
      </ul>
    </aside>
  {/if}

  <!-- Main Content -->
  <main class="content-area">
    {#if searchQuery}
      <!-- Search Results view -->
      <div class="search-results-info">
        <div>
          Menampilkan hasil pencarian untuk <strong>"{searchQuery}"</strong>
        </div>
        <button onclick={clearSearch}>Bersihkan Pencarian</button>
      </div>

      {#if searchResults && searchResults.length > 0}
        {#each searchResults as category}
          <div class="subcategory-wrapper">
            <h2 class="section-title" style="font-size: 1.8rem; margin-top: 1rem; margin-bottom: 1.5rem;">
              {category.name}
            </h2>
            
            {#each category.subCategories as sub}
              <div style="margin-bottom: 2rem;">
                <h3 class="subcategory-title">{sub.name}</h3>

                {#if sub.type === 'tools'}
                  <div class="tools-grid">
                    {#each sub.items as item}
                      {@const tool = item as ToolItem}
                      <div class="tool-card" role="presentation" onmousemove={handleMouseMove}>
                        <div class="tool-header">
                          <span class="tool-name">{tool.name}</span>
                          {#if tool.isTempUnavailable}
                            <span class="tool-badge-temp">Temporary Unavailable</span>
                          {/if}
                        </div>
                        <p class="tool-card-body">{tool.description}</p>
                        <a href={tool.url} target="_blank" rel="noopener noreferrer" class="tool-link-btn">
                          Kunjungi Situs
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="7" y1="17" x2="17" y2="7"></line>
                            <polyline points="7 7 17 7 17 17"></polyline>
                          </svg>
                        </a>
                      </div>
                    {/each}
                  </div>
                {:else if sub.type === 'code'}
                  <div class="code-list">
                    {#each sub.items as item}
                      {@const code = item as CodeItem}
                      {@const copyId = `${category.name}-${sub.name}-${code.title}`}
                      <div class="code-card">
                        <div class="code-title">
                          <span>{code.title}</span>
                        </div>
                        {#if code.description}
                          <p class="code-desc">{code.description}</p>
                        {/if}
                        <div class="code-box-wrapper">
                          <pre class="code-box"><code>{code.code}</code></pre>
                          <button 
                            class="copy-btn" 
                            class:copied={copiedId === copyId}
                            onclick={() => copyText(code.code, copyId)}
                          >
                            {copiedId === copyId ? 'Disalin! ✓' : 'Salin'}
                          </button>
                        </div>
                        {#if code.example}
                          <div style="margin-top: 1rem;">
                            <span style="font-size: 0.8rem; color: var(--text-secondary); font-weight: 600;">Contoh Penggunaan:</span>
                            <pre class="code-box" style="margin-top: 0.25rem; opacity: 0.85;"><code>{code.example}</code></pre>
                          </div>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {:else if sub.type === 'raw'}
                  <pre class="raw-container"><code>{sub.rawContent}</code></pre>
                {/if}
              </div>
            {/each}
          </div>
        {/each}
      {:else}
        <div style="text-align: center; padding: 4rem 2rem; color: var(--text-secondary);">
          <span style="font-size: 3rem;">🔍</span>
          <p style="margin-top: 1rem; font-size: 1.1rem;">Tidak ada hasil yang cocok dengan kata kunci Anda.</p>
        </div>
      {/if}
    {:else if activeCategory}
      <!-- Standard Category view -->
      <div class="section-header">
        <h1 class="section-title">{activeCategory.name}</h1>
        <p class="section-desc">Koleksi referensi dan kakas terkurasi berkualitas tinggi untuk {activeCategory.name.toLowerCase()}.</p>
      </div>

      {#each activeCategory.subCategories as sub}
        <div class="subcategory-wrapper" id={sub.name.toLowerCase().replace(/\s+/g, '-')}>
          <h3 class="subcategory-title">{sub.name}</h3>

          {#if sub.type === 'tools'}
            <div class="tools-grid">
              {#each sub.items as item}
                {@const tool = item as ToolItem}
                <div class="tool-card" role="presentation" onmousemove={handleMouseMove}>
                  <div class="tool-header">
                    <span class="tool-name">{tool.name}</span>
                    {#if tool.isTempUnavailable}
                      <span class="tool-badge-temp">Temporary Unavailable</span>
                    {/if}
                  </div>
                  <p class="tool-card-body">{tool.description}</p>
                  <a href={tool.url} target="_blank" rel="noopener noreferrer" class="tool-link-btn">
                    Kunjungi Situs
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                      <line x1="7" y1="17" x2="17" y2="7"></line>
                      <polyline points="7 7 17 7 17 17"></polyline>
                    </svg>
                  </a>
                </div>
              {/each}
            </div>
          {:else if sub.type === 'code'}
            <div class="code-list">
              {#each sub.items as item}
                {@const code = item as CodeItem}
                {@const copyId = `${activeCategory.name}-${sub.name}-${code.title}`}
                <div class="code-card">
                  <div class="code-title">
                    <span>{code.title}</span>
                  </div>
                  {#if code.description}
                    <p class="code-desc">{code.description}</p>
                  {/if}
                  <div class="code-box-wrapper">
                    <pre class="code-box"><code>{code.code}</code></pre>
                    <button 
                      class="copy-btn" 
                      class:copied={copiedId === copyId}
                      onclick={() => copyText(code.code, copyId)}
                    >
                      {copiedId === copyId ? 'Disalin! ✓' : 'Salin'}
                    </button>
                  </div>
                  {#if code.example}
                    <div style="margin-top: 1rem;">
                      <span style="font-size: 0.8rem; color: var(--text-secondary); font-weight: 600;">Contoh Penggunaan:</span>
                      <pre class="code-box" style="margin-top: 0.25rem; opacity: 0.85;"><code>{code.example}</code></pre>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {:else if sub.type === 'raw'}
            <pre class="raw-container"><code>{sub.rawContent}</code></pre>
          {/if}
        </div>
      {/each}
    {/if}
  </main>
</div>
