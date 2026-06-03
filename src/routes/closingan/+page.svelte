<script lang="ts">
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  type Row = PageData['snapshots']['last7']['rows'][number];

  type StatusSortKey = 'none' | 'cpuAverage' | 'cpuStatus' | 'ramAverage' | 'ramStatus';
  type AveragePeriod = 'last7' | 'previousMonth';

  let snapshots = $state(data.snapshots);
  let filterLocation = $state<'all' | 'on-premise' | 'cloud'>('all');
  let averagePeriod = $state<AveragePeriod>('last7');
  let refreshLoading = $state(false);
  let refreshError = $state<string | null>(null);
  let statusSortKey = $state<StatusSortKey>('none');
  let statusSortDirection = $state<'asc' | 'desc'>('desc');

  const currentSnapshot = $derived(snapshots[averagePeriod]);
  const currentRows = $derived(currentSnapshot.rows);
  const onPremiseCount = $derived(currentRows.filter((row) => row.location === 'on-premise').length);
  const cloudCount = $derived(currentRows.filter((row) => row.location === 'cloud').length);
  const criticalCount = $derived(currentRows.filter((row) => row.cpuStatus === 'CRITICAL' || row.ramStatus === 'CRITICAL').length);
  const visibleRows = $derived.by(() => {
    const filtered = currentRows.filter((row) => filterLocation === 'all' || row.location === filterLocation);
    return filtered.sort((a, b) => compareRows(a, b));
  });

  function formatMetric(value: number | null): string {
    return value === null ? '-' : `${value.toFixed(2)}%`;
  }

  async function refreshFromZabbix(): Promise<void> {
    refreshLoading = true;
    refreshError = null;
    try {
      const response = await fetch('/closingan/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ period: averagePeriod })
      });
      const result = (await response.json()) as PageData['snapshots']['last7'] & { connected: boolean; error?: string };
      if (!response.ok || !result.connected) {
        refreshError = result.error ?? 'Failed to refresh closingan data';
      }
      snapshots = { ...snapshots, [averagePeriod]: { period: result.period, rows: result.rows, lastRefreshedAt: result.lastRefreshedAt } };
    } catch (error) {
      refreshError = error instanceof Error ? error.message : 'Failed to refresh closingan data';
    } finally {
      refreshLoading = false;
    }
  }

  function changeAveragePeriod(period: AveragePeriod): void {
    averagePeriod = period;
    refreshError = null;
  }

  function formatMemoryGb(bytes: number | null): string {
    if (bytes === null) return '-';
    const gb = bytes / 1024 / 1024 / 1024;
    return gb >= 10 ? String(Math.round(gb)) : gb.toFixed(1);
  }

  function statusClass(status: string): 'normal' | 'warning' | 'critical' | 'unknown' {
    if (status === 'NORMAL') return 'normal';
    if (status === 'WASPADA') return 'warning';
    if (status === 'CRITICAL') return 'critical';
    return 'unknown';
  }

  function statusRank(status: string): number | null {
    if (status === 'CRITICAL') return 3;
    if (status === 'WASPADA') return 2;
    if (status === 'NORMAL') return 1;
    return null;
  }

  function compareNullableRank(a: number | null, b: number | null): number {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return statusSortDirection === 'asc' ? a - b : b - a;
  }

  function compareRows(a: Row, b: Row): number {
    if (statusSortKey === 'cpuAverage') {
      const result = compareNullableRank(a.cpuAverage, b.cpuAverage);
      if (result !== 0) return result;
    }

    if (statusSortKey === 'cpuStatus') {
      const result = compareNullableRank(statusRank(a.cpuStatus), statusRank(b.cpuStatus));
      if (result !== 0) return result;
    }

    if (statusSortKey === 'ramAverage') {
      const result = compareNullableRank(a.ramAverage, b.ramAverage);
      if (result !== 0) return result;
    }

    if (statusSortKey === 'ramStatus') {
      const result = compareNullableRank(statusRank(a.ramStatus), statusRank(b.ramStatus));
      if (result !== 0) return result;
    }

    return a.serverName.localeCompare(b.serverName);
  }

  function sortStatus(key: Exclude<StatusSortKey, 'none'>): void {
    if (statusSortKey === key) {
      statusSortDirection = statusSortDirection === 'desc' ? 'asc' : 'desc';
      return;
    }

    statusSortKey = key;
    statusSortDirection = 'desc';
  }

  function sortIndicator(key: Exclude<StatusSortKey, 'none'>): string {
    if (statusSortKey !== key) return '↕';
    return statusSortDirection === 'desc' ? '↓' : '↑';
  }

  async function exportExcel(): Promise<void> {
    const XLSX = await import('xlsx');
    const rows = visibleRows.map((row, index) => ({
      NO: index + 1,
      Server: row.serverName,
      Center: row.center,
      'Total Core': row.totalCore ?? '',
      'CPU Average': row.cpuAverage === null ? '' : `${row.cpuAverage.toFixed(2)}%`,
      'CPU Status': row.cpuStatus,
      'RAM (GB)': formatMemoryGb(row.ramBytes),
      'RAM Average': row.ramAverage === null ? '' : `${row.ramAverage.toFixed(2)}%`,
      'RAM Status': row.ramStatus
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 32 },
      { wch: 22 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 10 },
      { wch: 14 },
      { wch: 14 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Closingan');
    const period = averagePeriod === 'last7' ? 'last-7-days' : 'previous-month';
    const location = filterLocation === 'all' ? 'all-servers' : filterLocation;
    XLSX.writeFile(workbook, `closingan-${location}-${period}.xlsx`);
  }

  function formatRefreshTime(value: string | null): string {
    return value ? new Date(value).toLocaleString('id') : 'Belum ada snapshot';
  }
</script>

<svelte:head>
  <title>Closingan - IT Operations Hub</title>
</svelte:head>

<div class="closingan-container">
  <div class="header">
    <div>
      <a class="back-link" href="/">← Back to overview</a>
      <h1>Closingan</h1>
      <p>Server readiness summary grouped by On Premise and Cloud.</p>
    </div>
    <span class="connection connected">
      <span></span>DB Snapshot
    </span>
  </div>

  <section class="summary-grid">
    <article>
      <span>On Premise</span>
      <strong>{onPremiseCount}</strong>
      <p>172.16.x.x servers</p>
    </article>
    <article>
      <span>Cloud</span>
      <strong>{cloudCount}</strong>
      <p>192.168.x.x servers</p>
    </article>
    <article class:warn={criticalCount > 0}>
      <span>Critical</span>
      <strong>{criticalCount}</strong>
      <p>CPU/RAM threshold</p>
    </article>
  </section>

  <section class="panel">
    <div class="panel-header">
      <div>
        <h2>Server Closingan</h2>
        <p>{visibleRows.length} server{visibleRows.length === 1 ? '' : 's'} displayed · Last refresh: {formatRefreshTime(currentSnapshot.lastRefreshedAt)}</p>
        {#if refreshError}<p class="refresh-error">{refreshError}</p>{/if}
      </div>
      <div class="panel-filters">
        <label class="location-filter">
          Location
          <select bind:value={filterLocation}>
            <option value="all">All servers</option>
            <option value="on-premise">On Premise</option>
            <option value="cloud">Cloud</option>
          </select>
        </label>
        <label class="location-filter">
          Average Period
          <select value={averagePeriod} onchange={(event) => changeAveragePeriod(event.currentTarget.value as AveragePeriod)}>
            <option value="last7">Last 7 days</option>
            <option value="previousMonth">Previous month</option>
          </select>
        </label>
        <button class="refresh-button" onclick={refreshFromZabbix} disabled={refreshLoading}>
          {refreshLoading ? 'Refreshing…' : 'Refresh from Zabbix'}
        </button>
        <button class="export-button" onclick={exportExcel} disabled={refreshLoading || visibleRows.length === 0}>
          Export XLSX
        </button>
      </div>
    </div>

    {#if visibleRows.length > 0}
      <div class="table-wrapper excel-wrapper">
        <table class="excel-table">
          <thead>
            <tr>
              <th>NO</th>
              <th>Server</th>
              <th>Center</th>
              <th>Total Core</th>
              <th><button class="sort-button" onclick={() => sortStatus('cpuAverage')}>CPU Average <span>{sortIndicator('cpuAverage')}</span></button></th>
              <th><button class="sort-button" onclick={() => sortStatus('cpuStatus')}>CPU Status <span>{sortIndicator('cpuStatus')}</span></button></th>
              <th>RAM (GB)</th>
              <th><button class="sort-button" onclick={() => sortStatus('ramAverage')}>RAM Average <span>{sortIndicator('ramAverage')}</span></button></th>
              <th><button class="sort-button" onclick={() => sortStatus('ramStatus')}>RAM Status <span>{sortIndicator('ramStatus')}</span></button></th>
            </tr>
          </thead>
          <tbody>
            {#each visibleRows as row, index (row.hostId)}
              <tr>
                <td class="no">{index + 1}</td>
                <td class="server-cell">{row.serverName}</td>
                <td>{row.center}</td>
                <td class="number-cell">{row.totalCore ?? '-'}</td>
                <td class="number-cell">{formatMetric(row.cpuAverage)}</td>
                <td><span class={`status-pill ${statusClass(row.cpuStatus)}`}>{row.cpuStatus}</span></td>
                <td class="number-cell">{formatMemoryGb(row.ramBytes)}</td>
                <td class="number-cell">{formatMetric(row.ramAverage)}</td>
                <td><span class={`status-pill ${statusClass(row.ramStatus)}`}>{row.ramStatus}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <div class="empty-state">Belum ada data snapshot untuk filter/periode ini. Klik <strong>Refresh from Zabbix</strong> untuk mengambil data terbaru.</div>
    {/if}
  </section>
</div>

<style>
  :global(body) {
    background: #f8fafc;
    color: #0f172a;
  }

  .closingan-container {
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

  .header p,
  .panel-header p {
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

  .summary-grid article,
  .panel {
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    background: white;
  }

  .summary-grid article {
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
  }

  .summary-grid p {
    margin: 2px 0 0;
    color: #64748b;
    font-size: 12px;
  }

  .panel {
    overflow: hidden;
    margin-top: 16px;
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    align-items: center;
    padding: 14px;
    border-bottom: 1px solid #e2e8f0;
  }

  .panel-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }

  .location-filter {
    display: grid;
    gap: 5px;
    color: #475569;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .location-filter select {
    min-width: 170px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: white;
    padding: 8px 10px;
    color: #0f172a;
    font-size: 13px;
    font-weight: 700;
    text-transform: none;
    letter-spacing: 0;
  }

  .refresh-error {
    color: #dc2626 !important;
    font-weight: 800;
  }

  .refresh-button,
  .export-button {
    align-self: end;
    border-radius: 8px;
    cursor: pointer;
    padding: 9px 12px;
    font-size: 12px;
    font-weight: 900;
  }

  .refresh-button {
    border: 1px solid #2563eb;
    background: #2563eb;
    color: white;
  }

  .refresh-button:hover:not(:disabled) {
    background: #1d4ed8;
  }

  .refresh-button:disabled,
  .export-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .export-button {
    border: 1px solid #15803d;
    background: #16a34a;
    color: white;
  }

  .export-button:hover:not(:disabled) {
    background: #15803d;
  }

  .panel-header h2 {
    margin: 0;
    font-size: 16px;
  }

  .table-wrapper {
    overflow-x: auto;
  }

  .excel-wrapper {
    border-top: 1px solid #cbd5e1;
    background: #ffffff;
  }

  .excel-table {
    width: 100%;
    min-width: 1080px;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .excel-table th,
  .excel-table td {
    padding: 7px 9px;
    text-align: left;
    border: 1px solid #cbd5e1;
    vertical-align: middle;
    background: #ffffff;
    line-height: 1.25;
  }

  .excel-table th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #e2e8f0;
    color: #0f172a;
    font-weight: 900;
    text-align: center;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .sort-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 100%;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font: inherit;
    text-transform: inherit;
    letter-spacing: inherit;
  }

  .sort-button span {
    color: #2563eb;
    font-size: 13px;
  }

  .excel-table tbody tr:nth-child(even) td {
    background: #f8fafc;
  }

  .excel-table tbody tr:hover td {
    background: #dbeafe;
  }

  .excel-table th:nth-child(1),
  .excel-table td:nth-child(1) {
    width: 48px;
    text-align: center;
  }

  .excel-table th:nth-child(2),
  .excel-table td:nth-child(2) {
    width: 245px;
  }

  .excel-table th:nth-child(3),
  .excel-table td:nth-child(3) {
    width: 150px;
  }

  .excel-table th:nth-child(4),
  .excel-table td:nth-child(4),
  .excel-table th:nth-child(7),
  .excel-table td:nth-child(7) {
    width: 90px;
    text-align: center;
  }

  .excel-table th:nth-child(5),
  .excel-table td:nth-child(5),
  .excel-table th:nth-child(8),
  .excel-table td:nth-child(8) {
    width: 110px;
    text-align: right;
  }

  .excel-table th:nth-child(6),
  .excel-table td:nth-child(6),
  .excel-table th:nth-child(9),
  .excel-table td:nth-child(9) {
    width: 115px;
    text-align: center;
  }

  .server-cell {
    font-weight: 700;
  }

  .number-cell {
    font-variant-numeric: tabular-nums;
  }

  .no {
    color: #334155;
    font-weight: 800;
  }

  .status-pill {
    display: inline-flex;
    min-width: 76px;
    justify-content: center;
    border-radius: 3px;
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 900;
  }

  .status-pill.normal {
    background: #dcfce7;
    color: #166534;
  }

  .status-pill.warning {
    background: #fef3c7;
    color: #92400e;
  }

  .status-pill.critical {
    background: #fee2e2;
    color: #991b1b;
  }

  .status-pill.unknown {
    background: #f1f5f9;
    color: #64748b;
  }

  .empty-state {
    padding: 18px;
    color: #64748b;
    font-size: 13px;
  }

  @media (max-width: 780px) {
    .closingan-container {
      padding: 16px;
    }

    .header {
      flex-direction: column;
    }

    .summary-grid {
      grid-template-columns: 1fr;
    }

    .panel-header {
      align-items: stretch;
      flex-direction: column;
    }

    .panel-filters {
      justify-content: stretch;
    }
  }
</style>
