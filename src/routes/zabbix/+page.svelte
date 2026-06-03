<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  type SortKey = 'name' | 'availability' | 'interfaces' | 'cpu' | 'ram' | 'hdd' | 'network' | 'tags' | 'hostId';
  type Host = PageData['zabbixHosts']['hosts'][number];
  type HistoryPoint = { clock: string; value: number };
  type HostHistory = { connected: boolean; cpu: HistoryPoint[]; memory: HistoryPoint[]; error?: string };
  type NetworkMetric = { hostId: string; avg15mBps: number | null; max1hBps: number | null };
  type HistoryTooltip = {
    host: Host;
    x: number;
    y: number;
    loading: boolean;
    data?: HostHistory;
    error?: string;
  };

  let filterAvailability = $state<'all' | 'available' | 'unavailable' | 'unknown'>('all');
  let filterLocation = $state<'all' | 'on-premise' | 'cloud'>('all');
  let searchQuery = $state('');
  let sortKey = $state<SortKey>('name');
  let sortDirection = $state<'asc' | 'desc'>('asc');
  let historyTooltip = $state<HistoryTooltip | null>(null);
  let networkMetrics = $state<Record<string, NetworkMetric>>({});
  let networkLoading = $state(false);
  const historyCache = new Map<string, HostHistory>();

  onMount(() => {
    void loadNetworkMetrics();
  });

  const hosts = $derived.by(() => {
    const query = searchQuery.trim().toLowerCase();
    let filtered = data.zabbixHosts.hosts;

    if (filterAvailability !== 'all') {
      filtered = filtered.filter((host) => host.availability === filterAvailability);
    }

    if (filterLocation !== 'all') {
      filtered = filtered.filter((host) => getHostLocation(host) === filterLocation);
    }

    if (query) {
      filtered = filtered.filter((host) => `${host.name} ${host.host} ${host.tags.join(' ')} ${host.interfaces.join(' ')}`.toLowerCase().includes(query));
    }

    return [...filtered].sort((a, b) => compareHosts(a, b));
  });

  const unavailableCount = $derived(data.zabbixHosts.hosts.filter((host) => host.availability === 'unavailable').length);
  const onPremiseCount = $derived(data.zabbixHosts.hosts.filter((host) => getHostLocation(host) === 'on-premise').length);
  const cloudCount = $derived(data.zabbixHosts.hosts.filter((host) => getHostLocation(host) === 'cloud').length);

  function formatMetric(value: number | null): string {
    return value === null ? '-' : `${value}%`;
  }

  function getHostLocation(host: Host): 'on-premise' | 'cloud' | 'unknown' {
    if (host.interfaces.some((item) => item.startsWith('172.16.'))) return 'on-premise';
    if (host.interfaces.some((item) => item.startsWith('192.168.'))) return 'cloud';
    return 'unknown';
  }

  function formatMemory(bytes: number | null): string {
    if (bytes === null) return '-';
    const gb = bytes / 1024 / 1024 / 1024;
    return `${gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB`;
  }

  function getNetworkMetric(host: Host): NetworkMetric {
    return networkMetrics[host.hostId] ?? {
      hostId: host.hostId,
      avg15mBps: host.networkAvg15mBps,
      max1hBps: host.networkMax1hBps
    };
  }

  async function loadNetworkMetrics(): Promise<void> {
    networkLoading = true;
    try {
      const response = await fetch('/zabbix/network');
      const result = (await response.json()) as { connected: boolean; metrics?: Record<string, NetworkMetric> };
      if (result.connected && result.metrics) networkMetrics = result.metrics;
    } catch (error) {
      console.error('Failed to load Zabbix network metrics', error);
    } finally {
      networkLoading = false;
    }
  }

  function formatTraffic(bps: number | null): string {
    if (bps === null) return '-';
    const units = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps'];
    let value = bps;
    let unitIndex = 0;
    while (value >= 1000 && unitIndex < units.length - 1) {
      value /= 1000;
      unitIndex += 1;
    }

    const formatted = value >= 100 ? Math.round(value).toString() : value >= 10 ? value.toFixed(1) : value.toFixed(2);
    return `${formatted} ${units[unitIndex]}`;
  }

  function formatHostSpecs(host: Host): string {
    const cpu = host.cpuCount === null ? 'CPU: -' : `CPU: ${host.cpuCount} core${host.cpuCount === 1 ? '' : 's'}`;
    const ram = `RAM: ${formatMemory(host.memoryTotalBytes)}`;
    return `${cpu} · ${ram}`;
  }

  function sortBy(key: SortKey): void {
    if (sortKey === key) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
      return;
    }

    sortKey = key;
    sortDirection = key === 'cpu' || key === 'ram' || key === 'hdd' || key === 'network' ? 'desc' : 'asc';
  }

  function sortIcon(key: SortKey): string {
    if (sortKey !== key) return '↕';
    return sortDirection === 'asc' ? '↑' : '↓';
  }

  function compareValues(a: string | number | boolean, b: string | number | boolean): number {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }

  function compareHosts(a: Host, b: Host): number {
    const direction = sortDirection === 'asc' ? 1 : -1;
    const values: Record<SortKey, [string | number | boolean | null, string | number | boolean | null]> = {
      name: [a.name, b.name],
      availability: [a.availability, b.availability],
      interfaces: [a.interfaces.join(', '), b.interfaces.join(', ')],
      cpu: [a.cpuUtilization, b.cpuUtilization],
      ram: [a.memoryUtilization, b.memoryUtilization],
      hdd: [a.diskSystemUtilization, b.diskSystemUtilization],
      network: [getNetworkMetric(a).max1hBps, getNetworkMetric(b).max1hBps],
      tags: [a.tags.join(', '), b.tags.join(', ')],
      hostId: [Number(a.hostId), Number(b.hostId)]
    };

    const [left, right] = values[sortKey];

    // Keep empty CPU/RAM values at the bottom for both ascending and descending sorts.
    if (left === null && right === null) return a.name.localeCompare(b.name);
    if (left === null) return 1;
    if (right === null) return -1;

    const result = compareValues(left, right);
    return result === 0 ? a.name.localeCompare(b.name) : result * direction;
  }

  function moveHistoryTooltip(event: MouseEvent): void {
    if (!historyTooltip) return;
    historyTooltip = { ...historyTooltip, x: event.clientX + 14, y: event.clientY + 14 };
  }

  async function showHistoryTooltip(host: Host, event: MouseEvent): Promise<void> {
    moveHistoryTooltip(event);
    const cached = historyCache.get(host.hostId);
    historyTooltip = {
      host,
      x: event.clientX + 14,
      y: event.clientY + 14,
      loading: !cached,
      data: cached
    };

    if (cached) return;

    try {
      const response = await fetch(`/zabbix/history?hostId=${encodeURIComponent(host.hostId)}`);
      const result = (await response.json()) as HostHistory;
      historyCache.set(host.hostId, result);
      if (historyTooltip?.host.hostId === host.hostId) {
        historyTooltip = { ...historyTooltip, loading: false, data: result, error: result.error };
      }
    } catch {
      if (historyTooltip?.host.hostId === host.hostId) {
        historyTooltip = { ...historyTooltip, loading: false, error: 'Failed to load history' };
      }
    }
  }

  function hideHistoryTooltip(): void {
    historyTooltip = null;
  }

  function chartDomain(points: HistoryPoint[]): { min: number; mid: number; max: number } {
    if (points.length === 0) return { min: 0, mid: 50, max: 100 };

    const values = points.map((point) => point.value);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const center = (rawMin + rawMax) / 2;
    const range = Math.max(rawMax - rawMin, 12);
    const min = Math.max(0, center - range / 2 - 2);
    const max = Math.min(100, center + range / 2 + 2);
    return {
      min: Number(min.toFixed(1)),
      mid: Number(((min + max) / 2).toFixed(1)),
      max: Number(max.toFixed(1))
    };
  }

  function chartPath(points: HistoryPoint[], width = 210, height = 64): string {
    if (points.length === 0) return '';
    const domain = chartDomain(points);
    const span = Math.max(domain.max - domain.min, 1);
    const yFor = (value: number) => height - ((value - domain.min) / span) * height;

    if (points.length === 1) {
      const y = yFor(points[0].value);
      return `M 0 ${y} L ${width} ${y}`;
    }

    return points
      .map((point, index) => {
        const x = (index / (points.length - 1)) * width;
        const y = yFor(point.value);
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }

  function formatAxisValue(value: number): string {
    return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
  }

  function latestValue(points: HistoryPoint[]): string {
    return points.length ? `${points[points.length - 1].value}%` : '-';
  }

  function timeRange(points: HistoryPoint[]): string {
    if (points.length === 0) return 'No data';
    const first = new Date(points[0].clock).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' });
    const last = new Date(points[points.length - 1].clock).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' });
    return `${first} - ${last}`;
  }
</script>

<svelte:head>
  <title>Zabbix Servers - IT Operations Hub</title>
</svelte:head>

<div class="zabbix-container">
  <div class="header">
    <div>
      <a class="back-link" href="/">← Back to overview</a>
      <h1>Zabbix Servers</h1>
      <p>All registered hosts from Zabbix 5.0.2, read-only view.</p>
    </div>
    <span class="connection" class:connected={data.zabbixHosts.connected} class:disconnected={!data.zabbixHosts.connected}>
      <span></span>{data.zabbixHosts.connected ? 'Connected' : 'Disconnected'}
    </span>
  </div>

  <section class="summary-grid">
    <article>
      <span>Total Hosts</span>
      <strong>{data.zabbixHosts.hosts.length}</strong>
      <p>Registered in Zabbix</p>
    </article>
    <article>
      <span>Available</span>
      <strong>{data.zabbixHosts.hosts.length - unavailableCount}</strong>
      <p>Agent available/unknown</p>
    </article>
    <article class:warn={unavailableCount > 0}>
      <span>Unavailable</span>
      <strong>{unavailableCount}</strong>
      <p>Agent availability issue</p>
    </article>
    <article>
      <span>On Premise</span>
      <strong>{onPremiseCount}</strong>
      <p>172.16.x.x interfaces</p>
    </article>
    <article>
      <span>Cloud</span>
      <strong>{cloudCount}</strong>
      <p>192.168.x.x interfaces</p>
    </article>
  </section>

  <div class="filters">
    <label>
      Search
      <input bind:value={searchQuery} placeholder="Search host, tag, IP..." />
    </label>

    <label>
      Availability
      <select bind:value={filterAvailability}>
        <option value="all">All availability</option>
        <option value="available">Available</option>
        <option value="unavailable">Unavailable</option>
        <option value="unknown">Unknown</option>
      </select>
    </label>

    <label>
      Location
      <select bind:value={filterLocation}>
        <option value="all">All locations</option>
        <option value="on-premise">On premise (172.16.x.x)</option>
        <option value="cloud">Cloud (192.168.x.x)</option>
      </select>
    </label>

    <div class="count-info">
      {hosts.length} host{hosts.length !== 1 ? 's' : ''}
    </div>
  </div>

  {#if hosts.length > 0}
    <div class="table-wrapper">
      <table class="zabbix-table">
        <thead>
          <tr>
            <th><button class="sort-btn" onclick={() => sortBy('name')}>Server <span>{sortIcon('name')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('availability')}>Availability <span>{sortIcon('availability')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('interfaces')}>Interfaces <span>{sortIcon('interfaces')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('cpu')}>CPU <span>{sortIcon('cpu')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('ram')}>RAM <span>{sortIcon('ram')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('hdd')}>HDD / <span>{sortIcon('hdd')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('network')}>Network <span>{sortIcon('network')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('tags')}>Tags <span>{sortIcon('tags')}</span></button></th>
            <th><button class="sort-btn" onclick={() => sortBy('hostId')}>Host ID <span>{sortIcon('hostId')}</span></button></th>
          </tr>
        </thead>
        <tbody>
          {#each hosts as host (host.hostId)}
            <tr>
              <td>
                <strong>{host.name}</strong>
                {#if host.host !== host.name}
                  <p>{host.host}</p>
                {/if}
                <p class="host-specs">{formatHostSpecs(host)}</p>
                {#if host.error}
                  <small>{host.error}</small>
                {/if}
              </td>
              <td>
                <span class="availability-badge {host.availability}">{host.availability}</span>
              </td>
              <td class="compact-text">{host.interfaces.join(', ') || '-'}</td>
              <td
                class="metric-cell metric-hover"
                onmouseenter={(event) => showHistoryTooltip(host, event)}
                onmousemove={moveHistoryTooltip}
                onmouseleave={hideHistoryTooltip}
              >
                <span>{formatMetric(host.cpuUtilization)}</span>
                {#if host.cpuUtilization !== null}
                  <div class="metric-bar"><i style={`width: ${host.cpuUtilization}%`}></i></div>
                {/if}
              </td>
              <td
                class="metric-cell metric-hover"
                onmouseenter={(event) => showHistoryTooltip(host, event)}
                onmousemove={moveHistoryTooltip}
                onmouseleave={hideHistoryTooltip}
              >
                <span>{formatMetric(host.memoryUtilization)}</span>
                {#if host.memoryUtilization !== null}
                  <div class="metric-bar"><i style={`width: ${host.memoryUtilization}%`}></i></div>
                {/if}
              </td>
              <td class="metric-cell hdd-cell" class:hdd-green={host.diskSystemUtilization !== null && host.diskSystemUtilization <= 65} class:hdd-yellow={host.diskSystemUtilization !== null && host.diskSystemUtilization > 65 && host.diskSystemUtilization <= 85} class:hdd-red={host.diskSystemUtilization !== null && host.diskSystemUtilization > 85}>
                <span>{formatMetric(host.diskSystemUtilization)}</span>
                {#if host.diskSystemUtilization !== null}
                  <div class="metric-bar"><i style={`width: ${host.diskSystemUtilization}%`}></i></div>
                {/if}
              </td>
              <td class="traffic-cell">
                <span>Avg 15m: {networkLoading && getNetworkMetric(host).avg15mBps === null ? 'Loading…' : formatTraffic(getNetworkMetric(host).avg15mBps)}</span>
                <span>Max 1h: {networkLoading && getNetworkMetric(host).max1hBps === null ? 'Loading…' : formatTraffic(getNetworkMetric(host).max1hBps)}</span>
              </td>
              <td class="compact-text">{host.tags.join(', ') || '-'}</td>
              <td class="host-id">{host.hostId}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="empty-state">
      <strong>{data.zabbixHosts.connected ? 'No hosts found' : 'Zabbix not connected'}</strong>
      <p>{data.zabbixHosts.error ?? 'Try adjusting filters or check Zabbix configuration.'}</p>
    </div>
  {/if}

  {#if historyTooltip}
    <div class="history-tooltip" style={`left: ${historyTooltip.x}px; top: ${historyTooltip.y}px;`}>
      <div class="tooltip-header">
        <strong>{historyTooltip.host.name}</strong>
        <span>Last 15 minutes</span>
      </div>

      {#if historyTooltip.loading}
        <div class="tooltip-loading">Loading history…</div>
      {:else if historyTooltip.error && !historyTooltip.data}
        <div class="tooltip-loading">{historyTooltip.error}</div>
      {:else if historyTooltip.data}
        <div class="mini-chart-row">
          <div class="mini-chart-meta">
            <strong>CPU</strong>
            <span>{latestValue(historyTooltip.data.cpu)}</span>
          </div>
          <div class="chart-shell">
            <div class="chart-axis">
              <span>{formatAxisValue(chartDomain(historyTooltip.data.cpu).max)}</span>
              <span>{formatAxisValue(chartDomain(historyTooltip.data.cpu).mid)}</span>
              <span>{formatAxisValue(chartDomain(historyTooltip.data.cpu).min)}</span>
            </div>
            <svg viewBox="0 0 210 64" aria-label="CPU history chart">
              <path class="chart-grid" d="M0 0 L210 0 M0 32 L210 32 M0 64 L210 64" />
              <path class="chart-line cpu" d={chartPath(historyTooltip.data.cpu)} />
            </svg>
          </div>
          <div class="chart-footer"><small>{timeRange(historyTooltip.data.cpu)}</small><span>0–100%</span></div>
        </div>

        <div class="mini-chart-row">
          <div class="mini-chart-meta">
            <strong>RAM</strong>
            <span>{latestValue(historyTooltip.data.memory)}</span>
          </div>
          <div class="chart-shell">
            <div class="chart-axis">
              <span>{formatAxisValue(chartDomain(historyTooltip.data.memory).max)}</span>
              <span>{formatAxisValue(chartDomain(historyTooltip.data.memory).mid)}</span>
              <span>{formatAxisValue(chartDomain(historyTooltip.data.memory).min)}</span>
            </div>
            <svg viewBox="0 0 210 64" aria-label="RAM history chart">
              <path class="chart-grid" d="M0 0 L210 0 M0 32 L210 32 M0 64 L210 64" />
              <path class="chart-line ram" d={chartPath(historyTooltip.data.memory)} />
            </svg>
          </div>
          <div class="chart-footer"><small>{timeRange(historyTooltip.data.memory)}</small><span>0–100%</span></div>
        </div>

        {#if historyTooltip.data.error}
          <div class="tooltip-note">{historyTooltip.data.error}</div>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  :global(html) {
    min-height: 100%;
    overflow-y: scroll;
    scrollbar-gutter: stable;
  }

  :global(body) {
    min-height: 100vh;
    background: #f8fafc;
    color: #0f172a;
  }

  .zabbix-container {
    min-height: 100vh;
    max-width: 1500px;
    margin: 0 auto;
    padding: 24px;
    color: #0f172a;
  }

  .header {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    align-items: flex-start;
    margin-bottom: 18px;
  }

  .back-link {
    color: #2563eb;
    text-decoration: none;
    font-size: 12px;
    font-weight: 700;
  }

  h1 {
    margin: 10px 0 0;
    font-size: 28px;
    letter-spacing: -0.045em;
  }

  .header p {
    margin: 6px 0 0;
    color: #64748b;
    font-size: 13px;
  }

  .connection {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 999px;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }

  .connection.connected {
    border: 1px solid #bbf7d0;
    background: #f0fdf4;
    color: #166534;
  }

  .connection.disconnected {
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #991b1b;
  }

  .connection > span {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: currentColor;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }

  .summary-grid article {
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    background: white;
    padding: 14px;
  }

  .summary-grid article.warn {
    border-color: #fecaca;
    background: #fef2f2;
  }

  .summary-grid span {
    color: #64748b;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .summary-grid strong {
    display: block;
    margin-top: 8px;
    font-size: 24px;
    letter-spacing: -0.04em;
  }

  .summary-grid p {
    margin: 2px 0 0;
    color: #64748b;
    font-size: 12px;
  }

  .filters {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }

  .filters label {
    display: grid;
    gap: 4px;
    color: #64748b;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  input,
  select {
    min-width: 180px;
    padding: 8px 9px;
    border: 1px solid #e2e8f0;
    border-radius: 7px;
    background: white;
    color: #1e293b;
    font-size: 12px;
    font-weight: 500;
  }

  .count-info {
    color: #64748b;
    font-size: 12px;
    font-weight: 700;
  }

  .table-wrapper {
    min-height: max(560px, calc(100vh - 310px));
    width: 100%;
    overflow-x: auto;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: white;
  }

  .zabbix-table {
    width: 100%;
    min-width: 1460px;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 13px;
  }

  .zabbix-table thead {
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }

  .zabbix-table th,
  .zabbix-table td {
    padding: 11px;
    text-align: left;
    border-bottom: 1px solid #f1f5f9;
    color: #1e293b;
    vertical-align: top;
  }

  .zabbix-table th {
    color: #475569;
    font-weight: 800;
  }

  .sort-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .sort-btn span {
    color: #94a3b8;
    font-size: 11px;
  }

  .sort-btn:hover {
    color: #2563eb;
  }

  .zabbix-table tbody tr:hover {
    background: #f8fafc;
  }

  .zabbix-table td strong {
    display: block;
    font-size: 13px;
  }

  .zabbix-table td p,
  .zabbix-table td small {
    display: block;
    margin: 2px 0 0;
    color: #64748b;
    font-size: 11px;
  }

  .zabbix-table td small {
    color: #b91c1c;
  }

  .zabbix-table td .host-specs {
    color: #334155;
    font-size: 11px;
    font-weight: 700;
  }

  .compact-text {
    max-width: 260px;
    color: #475569;
    font-size: 12px;
  }

  .metric-cell {
    min-width: 86px;
    color: #475569;
    font-size: 12px;
    font-weight: 800;
  }

  .traffic-cell {
    display: grid;
    gap: 3px;
    min-width: 130px;
    color: #475569;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }

  .traffic-cell span:nth-child(2) {
    color: #0f172a;
  }

  .metric-bar {
    width: 70px;
    height: 5px;
    margin-top: 5px;
    overflow: hidden;
    border-radius: 999px;
    background: #e2e8f0;
  }

  .metric-bar i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #22c55e, #f59e0b);
  }

  .hdd-cell.hdd-green .metric-bar i {
    background: #22c55e;
  }

  .hdd-cell.hdd-yellow .metric-bar i {
    background: #f59e0b;
  }

  .hdd-cell.hdd-red .metric-bar i {
    background: #ef4444;
  }

  .hdd-cell.hdd-green span {
    color: #166534;
  }

  .hdd-cell.hdd-yellow span {
    color: #92400e;
  }

  .hdd-cell.hdd-red span {
    color: #991b1b;
  }

  .metric-hover {
    cursor: help;
  }

  .history-tooltip {
    position: fixed;
    z-index: 2000;
    width: 310px;
    padding: 12px;
    border: 1px solid #dbeafe;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.98);
    box-shadow: 0 18px 45px rgba(15, 23, 42, 0.18);
    color: #0f172a;
    pointer-events: none;
  }

  .tooltip-header {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: baseline;
    margin-bottom: 10px;
  }

  .tooltip-header strong {
    font-size: 13px;
  }

  .tooltip-header span,
  .mini-chart-row small,
  .chart-footer span,
  .tooltip-note,
  .tooltip-loading {
    color: #64748b;
    font-size: 11px;
    font-weight: 700;
  }

  .tooltip-loading {
    padding: 18px 0;
    text-align: center;
  }

  .mini-chart-row + .mini-chart-row {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #e2e8f0;
  }

  .mini-chart-meta {
    display: flex;
    justify-content: space-between;
    margin-bottom: 5px;
    font-size: 12px;
  }

  .mini-chart-meta span {
    font-weight: 900;
  }

  .chart-shell {
    display: grid;
    grid-template-columns: 42px 1fr;
    gap: 8px;
    align-items: stretch;
  }

  .chart-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: flex-end;
    color: #94a3b8;
    font-size: 10px;
    font-weight: 800;
    line-height: 1;
  }

  .mini-chart-row svg {
    display: block;
    width: 100%;
    height: 64px;
    overflow: visible;
  }

  .chart-footer {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-top: 4px;
    padding-left: 50px;
  }

  .chart-footer span {
    color: #94a3b8;
  }

  .chart-grid {
    stroke: #e2e8f0;
    stroke-width: 1;
  }

  .chart-line {
    fill: none;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .chart-line.cpu {
    stroke: #2563eb;
  }

  .chart-line.ram {
    stroke: #f59e0b;
  }

  .tooltip-note {
    margin-top: 8px;
  }

  .availability-badge {
    display: inline-block;
    border-radius: 999px;
    padding: 4px 8px;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .availability-badge.available {
    background: #dcfce7;
    color: #166534;
  }

  .availability-badge.unavailable {
    background: #fee2e2;
    color: #991b1b;
  }

  .availability-badge.unknown {
    background: #f1f5f9;
    color: #475569;
  }

  .host-id {
    color: #64748b;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
  }

  .empty-state {
    min-height: max(560px, calc(100vh - 310px));
    border: 1px dashed #e2e8f0;
    border-radius: 14px;
    padding: 22px;
    background: #f8fafc;
  }

  .empty-state strong {
    font-size: 14px;
  }

  .empty-state p {
    margin: 5px 0 0;
    color: #64748b;
    font-size: 13px;
  }

  @media (max-width: 780px) {
    .zabbix-container {
      padding: 16px;
    }

    .header {
      flex-direction: column;
    }

    .summary-grid {
      grid-template-columns: 1fr;
    }

    input,
    select {
      width: 100%;
    }
  }
</style>
