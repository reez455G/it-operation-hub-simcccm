<script lang="ts">
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  let sourceFilter = $state<'all' | 'GoTicket' | 'Zabbix' | 'Uptime Kuma'>('all');
  let severityFilter = $state<'all' | 'critical' | 'disaster' | 'high' | 'average' | 'warning' | 'medium' | 'low'>('all');

  const alerts = $derived.by(() => {
    let filtered = data.alerts;

    if (sourceFilter !== 'all') {
      filtered = filtered.filter((alert) => alert.source === sourceFilter);
    }

    if (severityFilter !== 'all') {
      filtered = filtered.filter((alert) => alert.severity === severityFilter);
    }

    return filtered;
  });

  const highCount = $derived(data.alerts.filter((alert) => ['critical', 'disaster', 'high'].includes(alert.severity)).length);
  const connectionOk = $derived(data.connected.goticket && data.connected.zabbix && data.connected.uptimeKuma);
</script>

<svelte:head>
  <title>Alert Dashboard - IT Operations Hub</title>
</svelte:head>

<div class="alerts-container">
  <div class="header">
    <div>
      <a class="back-link" href="/">← Back to overview</a>
      <h1>Alert Dashboard</h1>
      <p>Centralized alerts from GoTicket, Zabbix, and Uptime Kuma.</p>
    </div>
    <span class="connection" class:connected={connectionOk} class:disconnected={!connectionOk}>
      <span></span>{connectionOk ? 'All connected' : 'Partial connection'}
    </span>
  </div>

  <section class="summary-grid">
    <article>
      <span>Total Alerts</span>
      <strong>{data.alerts.length}</strong>
      <p>Open operational alerts</p>
    </article>
    <article class:warn={highCount > 0}>
      <span>High Priority</span>
      <strong>{highCount}</strong>
      <p>Critical/high/disaster</p>
    </article>
    <article>
      <span>Sources</span>
      <strong>3</strong>
      <p>GoTicket · Zabbix · Kuma</p>
    </article>
  </section>

  <div class="source-status">
    <span class:ok={data.connected.goticket}>GoTicket</span>
    <span class:ok={data.connected.zabbix}>Zabbix</span>
    <span class:ok={data.connected.uptimeKuma}>Uptime Kuma</span>
  </div>

  <div class="filters">
    <label>
      Source
      <select bind:value={sourceFilter}>
        <option value="all">All sources</option>
        <option value="GoTicket">GoTicket</option>
        <option value="Zabbix">Zabbix</option>
        <option value="Uptime Kuma">Uptime Kuma</option>
      </select>
    </label>

    <label>
      Severity
      <select bind:value={severityFilter}>
        <option value="all">All severity</option>
        <option value="critical">Critical</option>
        <option value="disaster">Disaster</option>
        <option value="high">High</option>
        <option value="average">Average</option>
        <option value="warning">Warning</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
    </label>

    <div class="count-info">{alerts.length} alert{alerts.length !== 1 ? 's' : ''}</div>
  </div>

  <section class="alerts-results">
    {#if alerts.length > 0}
      <div class="alert-list">
        {#each alerts as alert}
          <article class="alert-card">
            <div class="alert-topline">
              <span class="source">{alert.source}</span>
              <span class="severity {alert.severity}">{alert.severity}</span>
            </div>
            <strong>{alert.title}</strong>
            <p>{alert.target}</p>
            <small>{alert.detail} · {new Date(alert.createdAt).toLocaleString('id')}</small>
          </article>
        {/each}
      </div>
    {:else}
      <div class="empty-state">
        <strong>No alerts found</strong>
        <p>No active alerts match the selected filters.</p>
      </div>
    {/if}
  </section>
</div>

<style>
  :global(html) {
    min-height: 100%;
    overflow-y: scroll;
    background: #f8fafc;
  }

  :global(body) {
    min-width: 100%;
    min-height: 100vh;
    background: #f8fafc;
    color: #0f172a;
  }

  .alerts-container {
    width: 100%;
    min-height: 100vh;
    max-width: 1400px;
    margin: 0 auto;
    padding: 24px;
    color: #0f172a;
    box-sizing: border-box;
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

  .connection,
  .source-status span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 999px;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #991b1b;
  }

  .connection.connected,
  .source-status span.ok {
    border-color: #bbf7d0;
    background: #f0fdf4;
    color: #166534;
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
    margin-bottom: 12px;
  }

  .summary-grid article,
  .alert-card {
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

  .source-status,
  .filters {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  .filters {
    align-items: flex-end;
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

  select {
    min-width: 170px;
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

  .alerts-results {
    width: 100%;
    min-height: 620px;
    border: 1px solid transparent;
    box-sizing: border-box;
  }

  .alert-list {
    width: 100%;
    min-height: 620px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: start;
    gap: 12px;
  }

  .alert-card {
    min-width: 0;
  }

  .alert-topline {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }

  .source,
  .severity {
    border-radius: 999px;
    padding: 4px 8px;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
  }

  .source {
    background: #eff6ff;
    color: #1d4ed8;
  }

  .severity {
    background: #f1f5f9;
    color: #475569;
  }

  .severity.critical,
  .severity.disaster,
  .severity.high {
    background: #fee2e2;
    color: #991b1b;
  }

  .severity.average,
  .severity.warning,
  .severity.medium {
    background: #fef3c7;
    color: #92400e;
  }

  .severity.low {
    background: #dcfce7;
    color: #166534;
  }

  .alert-card strong {
    display: block;
    font-size: 14px;
    line-height: 1.35;
  }

  .alert-card p,
  .alert-card small {
    display: block;
    margin-top: 5px;
    color: #64748b;
    font-size: 12px;
    line-height: 1.45;
  }

  .empty-state {
    width: 100%;
    min-height: 620px;
    border: 1px dashed #e2e8f0;
    border-radius: 14px;
    padding: 22px;
    background: white;
    box-sizing: border-box;
  }

  @media (max-width: 820px) {
    .alerts-container {
      padding: 16px;
    }

    .header {
      flex-direction: column;
    }

    .summary-grid,
    .alert-list {
      grid-template-columns: 1fr;
    }
  }
</style>
