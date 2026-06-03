<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '$lib/components/AppShell.svelte';
  import OpsHero from '$lib/components/ops/OpsHero.svelte';
  import type { PageData } from './$types';
  import type { UptimeKumaDnsMonitor, UptimeKumaDnsMonitorsResult, UptimeKumaMonitorHistoryResult } from '$lib/server/uptime-kuma';

  let { data }: { data: PageData } = $props();

  const shell = $derived(data.opsShell);
  const profileName = $derived(shell?.user?.displayName || 'Ops Team');
  const profileEmail = $derived(shell?.user?.email ?? 'Administrator');
  const profileAvatarUrl = $derived(shell?.user?.avatarUrl ?? '');
  const profileInitials = $derived((shell?.user?.displayName || shell?.user?.email || 'IT').slice(0, 2).toUpperCase());

  let monitors = $state<UptimeKumaDnsMonitorsResult>({ connected: false, monitors: [] });
  let monitorsLoading = $state(true);
  let filterStatus = $state<'all' | 'up' | 'down' | 'pending' | 'unknown'>('all');
  let filterType = $state('all');
  let sortBy = $state<'hostname' | 'status' | 'response'>('hostname');
  let sortDirection = $state<'asc' | 'desc'>('asc');
  let searchQuery = $state('');
  let responseTooltip = $state<{ record: UptimeKumaDnsMonitor; x: number; y: number; loading: boolean; history?: UptimeKumaMonitorHistoryResult; error?: string } | null>(null);
  const monitorHistoryCache = new Map<string, UptimeKumaMonitorHistoryResult>();

  onMount(async () => {
    try {
      const response = await fetch('/dns-records/monitors');
      monitors = await response.json();
    } catch (error) {
      monitors = {
        connected: false,
        monitors: [],
        error: error instanceof Error ? error.message : 'Failed to load DNS monitors'
      } as UptimeKumaDnsMonitorsResult & { error?: string };
    } finally {
      monitorsLoading = false;
    }
  });

  const records = $derived.by(() => {
    const query = searchQuery.trim().toLowerCase();
    let filtered = monitors.monitors;

    if (query) {
      filtered = filtered.filter((record) => `${record.hostname} ${record.name} ${record.type} ${record.port ?? ''} ${record.status} ${record.monitorId}`.toLowerCase().includes(query));
    }

    if (filterStatus !== 'all') {
      filtered = filtered.filter((record) => record.status === filterStatus);
    }

    if (filterType !== 'all') {
      filtered = filtered.filter((record) => record.type === filterType);
    }

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      if (sortBy === 'response') return (a.responseTime ?? 999999) - (b.responseTime ?? 999999);
      return a.hostname.localeCompare(b.hostname);
    });

    return sortDirection === 'desc' ? sorted.reverse() : sorted;
  });

  function setColumnSort(column: 'status' | 'response'): void {
    if (sortBy === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
      return;
    }

    sortBy = column;
    sortDirection = column === 'response' ? 'desc' : 'asc';
  }

  const upCount = $derived(monitors.monitors.filter((record) => record.status === 'up').length);
  const monitorTypes = $derived([...new Set(monitors.monitors.map((record) => record.type).filter(Boolean))].sort());

  async function showResponseTooltip(record: UptimeKumaDnsMonitor, event: MouseEvent): Promise<void> {
    const cached = monitorHistoryCache.get(record.monitorId);
    responseTooltip = { record, x: event.clientX + 14, y: event.clientY + 14, loading: !cached, history: cached };
    if (cached) return;

    try {
      const response = await fetch(`/dns-records/history?monitorId=${encodeURIComponent(record.monitorId)}`);
      const result = (await response.json()) as UptimeKumaMonitorHistoryResult;
      monitorHistoryCache.set(record.monitorId, result);
      if (responseTooltip?.record.monitorId === record.monitorId) {
        responseTooltip = { ...responseTooltip, loading: false, history: result, error: result.error };
      }
    } catch {
      if (responseTooltip?.record.monitorId === record.monitorId) {
        responseTooltip = { ...responseTooltip, loading: false, error: 'Failed to load 24h history' };
      }
    }
  }

  function moveResponseTooltip(event: MouseEvent): void {
    if (!responseTooltip) return;
    responseTooltip = { ...responseTooltip, x: event.clientX + 14, y: event.clientY + 14 };
  }

  function hideResponseTooltip(): void {
    responseTooltip = null;
  }

  function formatResponseTime(value?: number | null): string {
    return value !== undefined && value !== null ? `${value}ms` : '-';
  }

  function formatUptime(value?: number | null): string {
    return value !== undefined && value !== null ? `${value}%` : '-';
  }

  function formatSpikeTime(value?: string): string {
    if (!value) return '-';
    return new Date(value).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' });
  }
</script>

<svelte:head>
  <title>DNS Records · IT Operations Hub</title>
</svelte:head>

<AppShell
  activePath="/dns-records"
  alertCount={shell?.alertCount ?? 0}
  alertProblems={shell?.alertProblems ?? []}
  alertConnected={shell?.alertConnected ?? false}
  profileName={profileName}
  profileEmail={profileEmail}
  profileAvatarUrl={profileAvatarUrl}
  profileInitials={profileInitials}
>
  <OpsHero
    kicker="DNS Records"
    title="DNS Monitor Records"
    description="Scan all Uptime Kuma metrics: DNS, ping, TCP port, HTTP, dan tipe monitor lain. Data dimuat terpisah agar halaman tetap ringan."
    syncText={monitorsLoading ? 'Loading Uptime Kuma...' : monitors.connected ? `${upCount}/${monitors.monitors.length} DNS up` : 'Kuma disconnected'}
  />

  <section class="filters panel">
    <label>
      Search
      <input bind:value={searchQuery} placeholder="Search hostname, monitor, status..." />
    </label>

    <label>
      Filter
      <select bind:value={filterStatus}>
        <option value="all">All statuses</option>
        <option value="up">Up</option>
        <option value="down">Down</option>
        <option value="pending">Pending</option>
        <option value="unknown">Unknown</option>
      </select>
    </label>

    <label>
      Type
      <select bind:value={filterType}>
        <option value="all">All types</option>
        {#each monitorTypes as type}
          <option value={type}>{type}</option>
        {/each}
      </select>
    </label>

    <label>
      Sort
      <select bind:value={sortBy} onchange={() => (sortDirection = 'asc')}>
        <option value="hostname">Hostname (A→Z)</option>
        <option value="status">Status</option>
        <option value="response">Response time</option>
      </select>
    </label>

    <div class="count-info">
      {#if monitorsLoading}
        Loading monitors…
      {:else}
        {records.length} monitor{records.length !== 1 ? 's' : ''}
      {/if}
    </div>
  </section>

  {#if monitorsLoading}
    <div class="empty-state panel">
      <strong>Loading DNS monitors</strong>
      <p>Uptime Kuma data sedang dimuat lewat endpoint terpisah.</p>
    </div>
  {:else if records.length > 0}
    <div class="table-wrapper panel">
      <table class="dns-table">
        <thead>
          <tr>
            <th>Hostname</th>
            <th>Monitor Name</th>
            <th>Type</th>
            <th>Port</th>
            <th>
              <button class="sort-header" type="button" onclick={() => setColumnSort('status')}>
                Status <span>{sortBy === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span>
              </button>
            </th>
            <th>
              <button class="sort-header" type="button" onclick={() => setColumnSort('response')}>
                Response <span>{sortBy === 'response' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span>
              </button>
            </th>
            <th>Monitor ID</th>
          </tr>
        </thead>
        <tbody>
          {#each records as record (record.monitorId)}
            <tr>
              <td class="hostname">{record.hostname}</td>
              <td>{record.name}</td>
              <td><span class="type-badge">{record.type}</span></td>
              <td class="monitor-id">{record.port ?? '-'}</td>
              <td>
                <span class="status-badge" class:up={record.status === 'up'} class:down={record.status === 'down'} class:pending={record.status === 'pending'}>
                  {record.status}
                </span>
              </td>
              <td
                class="response-cell"
                onmouseenter={(event) => showResponseTooltip(record, event)}
                onmousemove={moveResponseTooltip}
                onmouseleave={hideResponseTooltip}
              >
                {formatResponseTime(record.responseTime)}
              </td>
              <td class="monitor-id">{record.monitorId}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="empty-state panel">
      <strong>No DNS monitors found</strong>
      <p>{monitors.connected ? 'DNS monitors will appear here after they are available in Uptime Kuma.' : 'Uptime Kuma is disconnected or unavailable.'}</p>
    </div>
  {/if}

  {#if responseTooltip}
    <div class="response-tooltip" style={`left: ${responseTooltip.x}px; top: ${responseTooltip.y}px;`}>
      <div class="tooltip-header">
        <strong>{responseTooltip.record.hostname}</strong>
        <span>{responseTooltip.record.name}</span>
      </div>
      <div class="tooltip-row"><span>Current ping</span><strong>{formatResponseTime(responseTooltip.record.responseTime)}</strong></div>
      {#if responseTooltip.loading}
        <div class="tooltip-row muted"><span>24h history</span><strong>Loading…</strong></div>
      {:else if responseTooltip.history?.connected}
        <div class="tooltip-row"><span>Avg ping 24h</span><strong>{formatResponseTime(responseTooltip.history.avgPing24h)}</strong></div>
        <div class="tooltip-row"><span>Max ping 24h</span><strong class:warn={responseTooltip.history.maxPing24h !== null && responseTooltip.history.maxPing24h >= 300}>{formatResponseTime(responseTooltip.history.maxPing24h)}</strong></div>
        <div class="tooltip-row"><span>Spike ≥{responseTooltip.history.spikeThresholdMs}ms</span><strong class:warn={responseTooltip.history.spikeCount24h > 0}>{responseTooltip.history.spikeCount24h} times</strong></div>
        <div class="tooltip-row"><span>Last spike</span><strong>{responseTooltip.history.lastSpike ? `${formatSpikeTime(responseTooltip.history.lastSpike.time)} · ${formatResponseTime(responseTooltip.history.lastSpike.ping)}` : '-'}</strong></div>
        {#if responseTooltip.history.recentSpikes.length > 0}
          <div class="spike-list">
            <span>Recent spikes</span>
            {#each responseTooltip.history.recentSpikes as spike}
              <div><span>{formatSpikeTime(spike.time)}</span><strong>{formatResponseTime(spike.ping)}</strong></div>
            {/each}
            {#if responseTooltip.history.spikeCount24h > responseTooltip.history.recentSpikes.length}
              <small>+{responseTooltip.history.spikeCount24h - responseTooltip.history.recentSpikes.length} more spikes</small>
            {/if}
          </div>
        {/if}
        <div class="tooltip-row"><span>Uptime 24h</span><strong>{formatUptime(responseTooltip.history.uptime24h)}</strong></div>
        <div class="tooltip-row muted"><span>Heartbeat samples</span><strong>{responseTooltip.history.beatCount}</strong></div>
      {:else}
        <div class="tooltip-row muted"><span>24h history</span><strong>{responseTooltip.error ?? responseTooltip.history?.error ?? 'Unavailable'}</strong></div>
      {/if}
    </div>
  {/if}
</AppShell>

<style>
  .panel {
    border: 1px solid var(--ops-border);
    border-radius: 16px;
    background: var(--ops-surface);
    box-shadow: 0 1px 2px var(--ops-shadow);
  }

  .filters {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 16px;
    padding: 14px;
    flex-wrap: wrap;
  }

  .filters label {
    display: grid;
    gap: 5px;
    color: var(--ops-secondary);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  input,
  select {
    min-width: 170px;
    border: 1px solid var(--ops-border);
    border-radius: 10px;
    background: var(--ops-surface-muted);
    color: var(--ops-text);
    padding: 9px 10px;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
  }

  input {
    min-width: 290px;
  }

  .count-info {
    color: var(--ops-secondary);
    font-size: 12px;
    font-weight: 800;
  }

  .table-wrapper {
    overflow-x: auto;
  }

  .dns-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  .dns-table thead {
    background: var(--ops-surface-muted);
    border-bottom: 1px solid var(--ops-border);
  }

  .dns-table th,
  .dns-table td {
    border-bottom: 1px solid var(--ops-border-soft);
    color: var(--ops-text);
    padding: 11px;
    text-align: left;
  }

  .dns-table th {
    color: var(--ops-secondary);
    font-weight: 900;
  }

  .sort-header {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: inherit;
    padding: 0;
    font: inherit;
    font-weight: 900;
    cursor: pointer;
  }

  .sort-header span {
    color: #2563eb;
    font-size: 11px;
  }

  .sort-header:hover {
    color: #2563eb;
  }

  .dns-table tbody tr:hover {
    background: var(--ops-surface-muted);
  }

  .hostname {
    color: var(--ops-text);
    font-weight: 800;
  }

  .type-badge,
  .status-badge {
    display: inline-block;
    border-radius: 999px;
    background: #f1f5f9;
    color: #475569;
    padding: 4px 8px;
    font-size: 10px;
    font-weight: 900;
    text-transform: uppercase;
  }

  .type-badge {
    background: #eff6ff;
    color: #2563eb;
  }

  .status-badge.up { background: #dcfce7; color: #166534; }
  .status-badge.down { background: #fee2e2; color: #991b1b; }
  .status-badge.pending { background: #fef3c7; color: #92400e; }

  .response-cell {
    cursor: help;
    font-weight: 800;
  }

  .monitor-id {
    color: var(--ops-secondary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
  }

  .response-tooltip {
    position: fixed;
    z-index: 2000;
    width: 245px;
    border: 1px solid #dbeafe;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.98);
    box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
    color: #0f172a;
    padding: 9px;
    pointer-events: none;
  }

  .tooltip-header {
    display: grid;
    gap: 1px;
    margin-bottom: 6px;
  }

  .tooltip-header strong { font-size: 12px; }
  .tooltip-header span { color: #64748b; font-size: 10px; font-weight: 700; }

  .tooltip-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    border-top: 1px solid #f1f5f9;
    padding: 4px 0;
    font-size: 11px;
  }

  .tooltip-row span { color: #64748b; font-weight: 700; }
  .tooltip-row strong { text-align: right; font-weight: 900; text-transform: uppercase; }
  .tooltip-row strong.warn { color: #991b1b; }
  .tooltip-row.muted strong { color: #94a3b8; font-size: 10px; text-transform: none; }

  .spike-list {
    display: grid;
    gap: 3px;
    border-top: 1px solid #f1f5f9;
    padding: 5px 0;
  }

  .spike-list > span { color: #64748b; font-size: 10px; font-weight: 800; text-transform: uppercase; }
  .spike-list div { display: flex; justify-content: space-between; font-size: 11px; }
  .spike-list div span { color: #64748b; font-weight: 700; }
  .spike-list div strong { color: #991b1b; }
  .spike-list small { color: #94a3b8; font-size: 10px; font-weight: 700; }

  .empty-state {
    border-style: dashed;
    padding: 22px;
  }

  .empty-state strong { font-size: 14px; }
  .empty-state p { margin: 5px 0 0; color: var(--ops-secondary); font-size: 13px; }
</style>
