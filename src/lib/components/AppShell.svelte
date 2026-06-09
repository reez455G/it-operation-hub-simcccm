<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  type NavItem = { label: string; href: string; icon: string };
  type AlertProblem = {
    name: string;
    severity: string | number;
    severityLabel: string;
    hosts: string[];
    clock: string;
  };

  let {
    activePath = '/',
    statusLabel = 'Normal',
    statusTone = 'normal',
    alertCount = 0,
    alertProblems = [],
    alertConnected = true,
    searchPlaceholder = 'Search updates, meetings, DNS...',
    sidebarNoteTitle = 'All core systems normal',
    sidebarNoteText = 'Last sync 2 minutes ago',
    profileName = 'Ops Team',
    profileEmail = 'Administrator',
    profileAvatarUrl = '',
    profileInitials = '',
    onEditProfile,
    onAbout,
    children
  }: {
    activePath?: string;
    statusLabel?: string;
    statusTone?: 'normal' | 'warning';
    alertCount?: number;
    alertProblems?: AlertProblem[];
    alertConnected?: boolean;
    searchPlaceholder?: string;
    sidebarNoteTitle?: string;
    sidebarNoteText?: string;
    profileName?: string;
    profileEmail?: string;
    profileAvatarUrl?: string;
    profileInitials?: string;
    onEditProfile?: () => void;
    onAbout?: () => void;
    children: Snippet;
  } = $props();

  const today = new Intl.DateTimeFormat('en', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date());

  const navItems: NavItem[] = [
    { label: 'Overview', href: '/', icon: 'O' },
    { label: 'Morning Briefing', href: '/morning-briefing', icon: 'B' },
    { label: 'Monitoring', href: '/monitoring', icon: 'M' },
    { label: 'DNS Records', href: '/dns-records', icon: 'D' },
    { label: 'Closingan', href: '/closingan', icon: 'C' }
  ];

  let sidebarCollapsed = $state(false);
  let darkMode = $state(false);
  let profileMenuOpen = $state(false);
  let alertMenuOpen = $state(false);

  onMount(() => {
    sidebarCollapsed = localStorage.getItem('ops-sidebar-collapsed') === 'true';
    darkMode = localStorage.getItem('ops-theme') === 'dark';
  });

  function toggleSidebar() {
    sidebarCollapsed = !sidebarCollapsed;
    localStorage.setItem('ops-sidebar-collapsed', String(sidebarCollapsed));
  }

  function toggleTheme() {
    darkMode = !darkMode;
    localStorage.setItem('ops-theme', darkMode ? 'dark' : 'light');
  }

  function formatRelativeAlertTime(clock: string): string {
    const timestamp = new Date(clock).getTime();
    if (!Number.isFinite(timestamp)) return '-';

    const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (diffSeconds < 60) return 'beberapa detik yang lalu';

    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes} menit yang lalu`;

    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} jam yang lalu`;

    return new Date(clock).toLocaleString('id');
  }
</script>

<svelte:head>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
</svelte:head>

<div class="ops-shell" class:sidebar-collapsed={sidebarCollapsed} class:dark={darkMode}>
  <button class="sidebar-toggle" onclick={toggleSidebar} aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'} title={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}>
    {sidebarCollapsed ? '›' : '‹'}
  </button>

  <aside class="sidebar" aria-label="IT Operations navigation">
    <div class="brand">
      <div class="brand-mark">IO</div>
      <div class="brand-copy">
        <p>IT Operations</p>
        <span>Internal Hub</span>
      </div>
    </div>

    <nav class="nav-list">
      {#each navItems as item}
        <a class:active={item.href === activePath} href={item.href} title={item.label}>
          <span class="nav-icon">{item.icon}</span>
          <span class="nav-label">{item.label}</span>
        </a>
      {/each}
    </nav>

    <div class="sidebar-card">
      <span class="eyebrow">System Health</span>
      <strong>{sidebarNoteTitle}</strong>
      <p>{sidebarNoteText}</p>
    </div>
  </aside>

  <div class="workspace">
    <header class="topbar">
      <div class="search-wrap">
        <div class="search">
          <span>⌘</span>
          <input placeholder={searchPlaceholder} />
        </div>
      </div>

      <div class="topbar-actions">
        <span class="date">{today}</span>
        <span class="status-badge" class:normal={statusTone === 'normal'} class:warning={statusTone === 'warning'}><span></span>{statusLabel}</span>
        <button class="theme-toggle" onclick={toggleTheme} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Light mode' : 'Dark mode'}>
          {darkMode ? '☀︎' : '◐'}
        </button>
        <div class="alert-menu-wrap">
          <button class="alert-bell" onclick={() => (alertMenuOpen = !alertMenuOpen)} aria-label="Open latest alerts" title="Latest alerts">
            🔔
            {#if alertCount > 0}<span class="alert-dot">{alertCount > 99 ? '99+' : alertCount}</span>{/if}
          </button>

          {#if alertMenuOpen}
            <div class="alert-dropdown">
              <div class="alert-dropdown-header">
                <strong>Latest Alerts</strong>
                <span>{alertCount} open</span>
              </div>

              {#if alertProblems.length > 0}
                {#each alertProblems.slice(0, 3) as problem}
                  <article class="alert-dropdown-item">
                    <span class="zabbix-severity severity-{String(problem.severity)}">{problem.severityLabel}</span>
                    <div>
                      <strong>{problem.name}</strong>
                      <p>{problem.hosts.join(', ') || 'Unknown host'} · {formatRelativeAlertTime(problem.clock)}</p>
                    </div>
                  </article>
                {/each}
              {:else}
                <div class="alert-dropdown-empty">
                  <strong>No open alerts</strong>
                  <p>{alertConnected ? 'All monitored hosts are clear.' : 'Zabbix disconnected.'}</p>
                </div>
              {/if}

              <a class="alert-view-all" href="/alerts">View all alerts</a>
            </div>
          {/if}
        </div>
        <div class="profile-menu-wrap">
          <button type="button" class="profile" onclick={() => (profileMenuOpen = !profileMenuOpen)} aria-label="Open profile menu">
            <div class="avatar">
              {#if profileAvatarUrl}
                <img src={profileAvatarUrl} alt="Profile" />
              {:else}
                {(profileInitials || profileName || profileEmail || 'IT').slice(0, 2).toUpperCase()}
              {/if}
            </div>
            <div>
              <strong>{profileName}</strong>
              <small>{profileEmail}</small>
            </div>
          </button>

          {#if profileMenuOpen}
            <div class="profile-dropdown">
              {#if onEditProfile}
                <button type="button" onclick={() => { onEditProfile?.(); profileMenuOpen = false; }}>Edit Profile</button>
              {/if}
              {#if onAbout}
                <button type="button" onclick={() => { onAbout?.(); profileMenuOpen = false; }}>About</button>
              {/if}
              <a href="/logout">Logout</a>
            </div>
          {/if}
        </div>
      </div>
    </header>

    <main class="content">
      {@render children()}
    </main>
  </div>
</div>

<style>
  :global(body) {
    margin: 0;
    background: #ffffff;
  }

  .ops-shell {
    --ops-bg: #f8fafc;
    --ops-surface: #ffffff;
    --ops-surface-muted: #f8fafc;
    --ops-border: #e5e7eb;
    --ops-border-soft: #f1f5f9;
    --ops-text: #0f172a;
    --ops-secondary: #64748b;
    --ops-muted: #94a3b8;
    --ops-shadow: rgba(15, 23, 42, 0.04);
    min-height: 100vh;
    background: var(--ops-bg);
    color: var(--ops-text);
    display: grid;
    grid-template-columns: 260px 1fr;
    font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    transition: grid-template-columns 0.24s ease, background 0.18s ease, color 0.18s ease;
  }

  .ops-shell.dark {
    --ops-bg: #0f172a;
    --ops-surface: #111827;
    --ops-surface-muted: #172033;
    --ops-border: #263244;
    --ops-border-soft: #1f2937;
    --ops-text: #e5e7eb;
    --ops-secondary: #94a3b8;
    --ops-muted: #64748b;
    --ops-shadow: rgba(0, 0, 0, 0.28);
  }

  .sidebar-toggle {
    position: fixed;
    left: 246px;
    top: 26px;
    z-index: 9999;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ops-border);
    border-radius: 999px;
    background: var(--ops-surface);
    color: var(--ops-muted);
    cursor: pointer;
    font-size: 18px;
    line-height: 1;
    font-weight: 600;
    box-shadow: 0 4px 10px rgba(15, 23, 42, 0.06);
    transition: left 0.24s ease, transform 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
  }

  .sidebar-toggle:hover {
    transform: scale(1.04);
    color: #475569;
    border-color: #cbd5e1;
    box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  }

  .sidebar {
    position: sticky;
    top: 0;
    width: 260px;
    min-width: 0;
    max-width: 260px;
    height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 24px;
    border-right: 1px solid var(--ops-border);
    background: var(--ops-surface);
    padding: 20px 14px;
    box-sizing: border-box;
    overflow: hidden;
    transition: width 0.24s ease, max-width 0.24s ease, padding 0.24s ease, border-color 0.24s ease, background 0.24s ease;
  }

  .brand {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 4px 4px 14px;
    border-bottom: 1px solid var(--ops-border-soft);
    min-width: 0;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: var(--ops-text);
    color: var(--ops-surface);
    font-size: 13px;
    font-weight: 800;
  }

  .brand p,
  .brand span,
  .sidebar-card p {
    margin: 0;
  }

  .brand-copy {
    min-width: 0;
    transition: opacity 0.18s ease, width 0.24s ease;
  }

  .brand p {
    color: var(--ops-text);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .brand span,
  .sidebar-card p {
    color: var(--ops-secondary);
    font-size: 12px;
    white-space: nowrap;
  }

  .nav-list {
    display: grid;
    gap: 4px;
  }

  .nav-list a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 9px;
    border: 1px solid transparent;
    border-radius: 12px;
    color: var(--ops-secondary);
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
  }

  .nav-list a:hover {
    background: var(--ops-surface-muted);
    color: var(--ops-text);
  }

  .nav-list a.active {
    background: var(--ops-surface);
    color: var(--ops-text);
    border-color: #dbeafe;
    box-shadow: 0 6px 16px rgba(37, 99, 235, 0.08);
  }

  .nav-label {
    white-space: nowrap;
    transition: opacity 0.16s ease, width 0.24s ease;
  }

  .ops-shell.sidebar-collapsed .nav-list a {
    justify-content: center;
    padding: 9px;
  }

  .nav-icon {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border-radius: 7px;
    background: #eef2ff;
    color: #2563eb;
    font-size: 11px;
    font-weight: 800;
  }

  .sidebar-card {
    margin-top: auto;
    border: 1px solid var(--ops-border);
    border-radius: 16px;
    background: var(--ops-surface);
    padding: 14px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  }

  .eyebrow {
    color: #2563eb;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .sidebar-card strong {
    display: block;
    margin: 8px 0 4px;
    color: var(--ops-text);
    font-size: 13px;
  }

  .workspace {
    min-width: 0;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    height: 68px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--ops-border);
    background: color-mix(in srgb, var(--ops-surface) 92%, transparent);
    backdrop-filter: blur(10px);
    padding: 0 28px;
    box-sizing: border-box;
  }

  .search-wrap {
    position: relative;
    width: min(440px, 42vw);
  }

  .search {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px solid var(--ops-border);
    border-radius: 12px;
    background: var(--ops-surface-muted);
    padding: 10px 12px;
    color: var(--ops-muted);
  }

  .search input {
    width: 100%;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ops-text);
    font: inherit;
    font-size: 13px;
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .date {
    color: var(--ops-secondary);
    font-size: 13px;
    font-weight: 600;
  }

  .theme-toggle,
  .alert-bell {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ops-border);
    border-radius: 999px;
    background: var(--ops-surface);
    color: var(--ops-secondary);
    cursor: pointer;
    font-size: 15px;
    line-height: 1;
    text-decoration: none;
    transition: transform 0.16s ease, color 0.16s ease, border-color 0.16s ease, background 0.16s ease;
  }

  .alert-menu-wrap,
  .profile-menu-wrap {
    position: relative;
  }

  .alert-bell {
    position: relative;
  }

  .alert-dropdown {
    position: absolute;
    top: calc(100% + 12px);
    right: 0;
    z-index: 40;
    width: 340px;
    overflow: hidden;
    border: 1px solid var(--ops-border);
    border-radius: 16px;
    background: var(--ops-surface);
    box-shadow: 0 22px 55px rgba(15, 23, 42, 0.18);
  }

  .alert-dropdown-header {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--ops-border);
  }

  .alert-dropdown-header strong {
    color: var(--ops-text);
    font-size: 13px;
  }

  .alert-dropdown-header span {
    color: var(--ops-secondary);
    font-size: 12px;
    font-weight: 800;
  }

  .alert-dropdown-item,
  .alert-dropdown-empty {
    display: grid;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--ops-border);
  }

  .alert-dropdown-item {
    grid-template-columns: auto 1fr;
    align-items: start;
  }

  .alert-dropdown-item strong,
  .alert-dropdown-empty strong {
    display: -webkit-box;
    overflow: hidden;
    color: var(--ops-text);
    font-size: 12px;
    line-height: 1.35;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .alert-dropdown-item p,
  .alert-dropdown-empty p {
    margin: 3px 0 0;
    color: var(--ops-secondary);
    font-size: 11px;
  }

  .alert-view-all {
    display: block;
    padding: 11px 14px;
    color: #2563eb;
    font-size: 12px;
    font-weight: 900;
    text-align: center;
    text-decoration: none;
  }

  .alert-view-all:hover {
    background: var(--ops-surface-muted);
  }

  .zabbix-severity {
    border-radius: 999px;
    padding: 3px 7px;
    color: #64748b;
    background: #f1f5f9;
    font-size: 10px;
    font-weight: 900;
    white-space: nowrap;
  }

  .severity-disaster,
  .severity-high,
  .severity-4,
  .severity-5 {
    color: #b91c1c;
    background: #fee2e2;
  }

  .severity-average,
  .severity-warning,
  .severity-2,
  .severity-3 {
    color: #c2410c;
    background: #ffedd5;
  }

  .theme-toggle:hover,
  .alert-bell:hover {
    transform: translateY(-1px);
    color: var(--ops-text);
    border-color: #93c5fd;
    background: var(--ops-surface-muted);
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 999px;
    padding: 4px 9px;
    font-size: 12px;
    font-weight: 700;
    width: fit-content;
  }

  .status-badge.normal {
    color: #15803d;
    background: #ecfdf3;
    border: 1px solid #bbf7d0;
  }

  .status-badge.warning {
    color: #c2410c;
    background: #fff7ed;
    border: 1px solid #fed7aa;
  }

  .status-badge > span {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #22c55e;
  }

  .alert-dot {
    position: absolute;
    top: -6px;
    right: -8px;
    min-width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--ops-surface);
    border-radius: 999px;
    background: #ef4444;
    color: white;
    padding: 0 4px;
    font-size: 9px;
    font-weight: 900;
  }

  .profile {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    color: var(--ops-text);
    padding: 0;
    cursor: pointer;
    text-align: left;
  }

  .avatar {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: #eff6ff;
    color: #2563eb;
    display: grid;
    place-items: center;
    font-size: 12px;
    font-weight: 800;
    overflow: hidden;
  }

  .profile strong,
  .profile small {
    display: block;
    line-height: 1.2;
  }

  .profile strong {
    font-size: 13px;
  }

  .profile small {
    color: var(--ops-secondary);
    font-size: 11px;
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .profile-dropdown {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    z-index: 40;
    width: 180px;
    overflow: hidden;
    border: 1px solid var(--ops-border);
    border-radius: 14px;
    background: var(--ops-surface);
    box-shadow: 0 18px 40px rgba(15, 23, 42, 0.14);
  }

  .profile-dropdown button,
  .profile-dropdown a {
    display: block;
    width: 100%;
    border: 0;
    background: transparent;
    color: var(--ops-text);
    padding: 10px 12px;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }

  .profile-dropdown button:hover,
  .profile-dropdown a:hover {
    background: var(--ops-surface-muted);
  }

  .content {
    padding: 28px;
  }

  .ops-shell.sidebar-collapsed {
    grid-template-columns: 0 1fr;
  }

  .ops-shell.sidebar-collapsed .sidebar {
    width: 0;
    max-width: 0;
    padding: 0;
    border-right: 0;
    background: transparent;
    overflow: hidden;
  }

  .ops-shell.sidebar-collapsed .sidebar-toggle {
    left: 14px;
  }

  .ops-shell.sidebar-collapsed .brand,
  .ops-shell.sidebar-collapsed .nav-list,
  .ops-shell.sidebar-collapsed .sidebar-card,
  .ops-shell.sidebar-collapsed .brand-copy,
  .ops-shell.sidebar-collapsed .nav-label {
    opacity: 0;
    width: 0;
    overflow: hidden;
    pointer-events: none;
  }

  @media (max-width: 820px) {
    .ops-shell,
    .ops-shell.sidebar-collapsed {
      grid-template-columns: 1fr;
    }

    .sidebar-toggle {
      display: none;
    }

    .sidebar {
      position: relative;
      width: 100%;
      max-width: none;
      height: auto;
    }

    .nav-list {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .topbar {
      align-items: stretch;
      flex-direction: column;
    }

    .topbar-actions {
      flex-wrap: wrap;
    }

    .content {
      padding: 18px;
    }
  }
</style>
