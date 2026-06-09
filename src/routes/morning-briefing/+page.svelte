<script lang="ts">
  import AppShell from '$lib/components/AppShell.svelte';
  import OpsHero from '$lib/components/ops/OpsHero.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const shell = $derived(data.opsShell);
  const briefing = $derived(data.briefing);
  const profileName = $derived(shell?.user?.displayName || 'Ops Team');
  const profileEmail = $derived(shell?.user?.email ?? 'Administrator');
  const profileAvatarUrl = $derived(shell?.user?.avatarUrl ?? '');
  const profileInitials = $derived((shell?.user?.displayName || shell?.user?.email || 'IT').slice(0, 2).toUpperCase());

  function severityClass(value: string): string {
    return value.toLowerCase();
  }
</script>

<svelte:head>
  <title>Morning Briefing · IT Operations Hub</title>
</svelte:head>

<AppShell
  activePath="/morning-briefing"
  alertCount={shell?.alertCount ?? 0}
  alertProblems={shell?.alertProblems ?? []}
  alertConnected={shell?.alertConnected ?? false}
  profileName={profileName}
  profileEmail={profileEmail}
  profileAvatarUrl={profileAvatarUrl}
  profileInitials={profileInitials}
>
  <OpsHero
    kicker="Morning Briefing"
    title="Daily Infrastructure Briefing"
    description="Management-ready operational review generated from Zabbix, Uptime Kuma, MikroTik/VPN, server metrics, DNS, SSL, and open incident signals from the last 24 hours."
    syncText={`Generated ${new Date(briefing.generatedAt).toLocaleString('id')}`}
  >
    <button class="primary-btn" type="button" onclick={() => location.reload()}>Refresh briefing</button>
  </OpsHero>

  <section class="top-metrics">
    <article class="metric-card panel score-card">
      <span class="metric-label">Infrastructure Health Score</span>
      <strong>{briefing.score}/100</strong>
      <p>{briefing.scoreLabel} · evidence-based rollup of critical, high, and medium signals</p>
    </article>

    <article class="metric-card panel">
      <span class="metric-label">Connected Sources</span>
      <strong>{data.briefing.dataStatus.filter((item) => item.connected).length}/{data.briefing.dataStatus.length}</strong>
      <p>Live feeds: Zabbix, Uptime Kuma, GoTicket, DNS inventory</p>
    </article>

    <article class="metric-card panel">
      <span class="metric-label">Open Incidents</span>
      <strong>{data.incidents.length}</strong>
      <p>Current GoTicket incident backlog</p>
    </article>

    <article class="metric-card panel">
      <span class="metric-label">Active DNS / SSL Alerts</span>
      <strong>{data.dnsAlerts.length}</strong>
      <p>{data.dnsAlerts.filter((alert) => alert.reason === 'ssl-expiring').length} SSL expiry risk(s)</p>
    </article>
  </section>

  <section class="briefing-grid">
    <article class="panel briefing-panel wide">
      <div class="section-head">
        <div>
          <h2>Executive Summary</h2>
          <p>Concise management view</p>
        </div>
      </div>
      <div class="summary-list">
        {#each briefing.executiveSummary as item}
          <div class={`summary-item ${severityClass(item.severity)}`}>
            <span>{item.text}</span>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Data Health</h2>
          <p>Source availability and notes</p>
        </div>
      </div>
      <div class="source-list">
        {#each briefing.dataStatus as source}
          <div class="source-item">
            <div>
              <strong>{source.source}</strong>
              <p>{source.note}</p>
            </div>
            <span class:up={source.connected} class:down={!source.connected}>{source.connected ? 'Connected' : 'Offline'}</span>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Incident Correlation</h2>
          <p>Major event clusters</p>
        </div>
      </div>
      <div class="correlation-list">
        {#each briefing.incidentCorrelations as incident}
          <div class={`correlation-card ${severityClass(incident.severity)}`}>
            <div class="correlation-title">
              <strong>{incident.name}</strong>
              <span>{incident.severity}</span>
            </div>
            <p><b>Affected:</b> {incident.affectedSystem}</p>
            <p><b>Root cause:</b> {incident.possibleRootCause}</p>
            <p><b>Business impact:</b> {incident.businessImpact}</p>
            <p><b>Action:</b> {incident.recommendedAction}</p>
            <ul>
              {#each incident.evidence.slice(0, 3) as item}
                <li>{item}</li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel wide">
      <div class="section-head">
        <div>
          <h2>Network Analysis</h2>
          <p>WAN, VPN, packet health proxy, and top traffic</p>
        </div>
      </div>
      <p class="analysis-text">{briefing.networkAnalysis.assessment}</p>
      <div class="dual-grid">
        <div>
          <h3>Top 10 busiest interfaces</h3>
          <div class="table-list">
            {#each briefing.networkAnalysis.topInterfaces as item}
              <div class="table-row">
                <div>
                  <strong>{item.name}</strong>
                  <p>{item.host}</p>
                </div>
                <span>{item.traffic}</span>
              </div>
            {/each}
          </div>
        </div>
        <div>
          <h3>Top unstable VPN connections</h3>
          <div class="bullet-card">
            {#if briefing.networkAnalysis.vpnProblems.length > 0}
              <ul>
                {#each briefing.networkAnalysis.vpnProblems.slice(0, 8) as item}
                  <li>{item}</li>
                {/each}
              </ul>
            {:else}
              <p>No unstable VPN connection detected in the current snapshot.</p>
            {/if}
          </div>
        </div>
      </div>
      <div class="note-list">
        {#each briefing.networkAnalysis.busiestNotes as note}
          <p>{note}</p>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Server Analysis</h2>
          <p>Linux, Windows, VM, container and application hosts</p>
        </div>
      </div>
      <div class="bullet-card">
        <ul>
          {#each briefing.serverAnalysis.anomalies as item}
            <li>{item}</li>
          {/each}
        </ul>
      </div>
      <div class="cluster-list">
        {#each briefing.serverAnalysis.clusters as cluster}
          <div class="cluster-card">
            <strong>{cluster.title}</strong>
            <ul>
              {#each cluster.bullets as bullet}
                <li>{bullet}</li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Database Analysis</h2>
          <p>Replication, resource pressure, and open-ticket signals</p>
        </div>
      </div>
      <div class="bullet-card">
        <ul>
          {#each briefing.databaseAnalysis.notes as item}
            <li>{item}</li>
          {/each}
        </ul>
      </div>
      <div class="bullet-card muted">
        <h3>Risks</h3>
        <ul>
          {#each briefing.databaseAnalysis.risks as item}
            <li>{item}</li>
          {/each}
        </ul>
      </div>
    </article>

    <article class="panel briefing-panel wide">
      <div class="section-head">
        <div>
          <h2>Application Analysis</h2>
          <p>Availability, latency, DNS, and SSL</p>
        </div>
      </div>
      <div class="dual-grid">
        <div class="bullet-card">
          <h3>General Notes</h3>
          <ul>
            {#each briefing.applicationAnalysis.notes as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
        <div class="bullet-card">
          <h3>SSL Expiry</h3>
          <ul>
            {#each briefing.applicationAnalysis.sslAlerts as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
        <div class="bullet-card">
          <h3>DNS / Availability</h3>
          <ul>
            {#each briefing.applicationAnalysis.dnsAlerts as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
        <div class="bullet-card">
          <h3>Latency</h3>
          <ul>
            {#each briefing.applicationAnalysis.latencyAlerts as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Security Analysis</h2>
          <p>Authentication, SSL, and exposure risk</p>
        </div>
      </div>
      <div class="security-score {severityClass(briefing.securityAnalysis.riskLevel)}">
        Risk level: <strong>{briefing.securityAnalysis.riskLevel}</strong>
      </div>
      <ul>
        {#each briefing.securityAnalysis.notes as item}
          <li>{item}</li>
        {/each}
      </ul>
    </article>

    <article class="panel briefing-panel wide">
      <div class="section-head">
        <div>
          <h2>Predictive Analysis</h2>
          <p>Likely issues in the next 7 / 14 / 30 days</p>
        </div>
      </div>
      <div class="predictive-grid">
        {#each briefing.predictiveAnalysis as block}
          <div class="predictive-card">
            <strong>{block.horizon}</strong>
            <ul>
              {#each block.items as item}
                <li>{item}</li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel briefing-panel">
      <div class="section-head">
        <div>
          <h2>Action Plan</h2>
          <p>Prioritized by business impact</p>
        </div>
      </div>
      <h3>Immediate Actions (Today)</h3>
      <ul>
        {#each briefing.actionPlan.immediate as item}
          <li>{item}</li>
        {/each}
      </ul>
      <h3>This Week</h3>
      <ul>
        {#each briefing.actionPlan.week as item}
          <li>{item}</li>
        {/each}
      </ul>
      <h3>Preventive Improvements</h3>
      <ul>
        {#each briefing.actionPlan.preventive as item}
          <li>{item}</li>
        {/each}
      </ul>
    </article>

    <article class="panel briefing-panel wide">
      <div class="section-head">
        <div>
          <h2>Final Conclusion</h2>
          <p>Systems requiring immediate attention, monitoring, and normal operations</p>
        </div>
      </div>
      <div class="dual-grid conclusion-grid">
        <div class="bullet-card critical">
          <h3>Immediate attention</h3>
          <ul>
            {#each briefing.finalConclusion.immediate as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
        <div class="bullet-card warning">
          <h3>Monitoring</h3>
          <ul>
            {#each briefing.finalConclusion.monitor as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
        <div class="bullet-card good">
          <h3>Operating normally</h3>
          <ul>
            {#each briefing.finalConclusion.normal as item}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
      </div>
    </article>
  </section>
</AppShell>

<style>
  .panel {
    border: 1px solid var(--ops-border);
    border-radius: 16px;
    background: var(--ops-surface);
    box-shadow: 0 1px 2px var(--ops-shadow);
  }

  .top-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 16px;
  }

  .metric-card {
    padding: 16px;
    min-height: 110px;
  }

  .metric-label {
    display: block;
    color: var(--ops-muted);
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .metric-card strong {
    display: block;
    margin-top: 8px;
    font-size: 30px;
    letter-spacing: -0.04em;
  }

  .metric-card p {
    margin: 6px 0 0;
    color: var(--ops-secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .score-card strong {
    font-size: 34px;
  }

  .briefing-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .briefing-panel {
    padding: 16px;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    margin-bottom: 12px;
  }

  .section-head h2,
  h3 {
    margin: 0;
  }

  .section-head p,
  .analysis-text,
  .bullet-card p,
  .summary-item span,
  .source-item p,
  .table-row p {
    color: var(--ops-secondary);
  }

  .summary-list,
  .source-list,
  .correlation-list,
  .table-list,
  .cluster-list,
  .predictive-grid {
    display: grid;
    gap: 10px;
  }

  .summary-item,
  .source-item,
  .table-row,
  .correlation-card,
  .cluster-card,
  .predictive-card,
  .bullet-card,
  .security-score {
    border: 1px solid var(--ops-border-soft);
    border-radius: 14px;
    background: var(--ops-surface-muted);
    padding: 12px;
  }

  .summary-item.critical,
  .correlation-card.critical,
  .bullet-card.critical {
    border-color: rgba(239, 68, 68, 0.2);
    background: rgba(254, 242, 242, 0.9);
  }

  .summary-item.high,
  .correlation-card.high,
  .bullet-card.warning,
  .security-score.high,
  .security-score.medium {
    border-color: rgba(245, 158, 11, 0.2);
    background: rgba(255, 251, 235, 0.95);
  }

  .summary-item.medium,
  .bullet-card.good {
    border-color: rgba(59, 130, 246, 0.16);
    background: rgba(239, 246, 255, 0.9);
  }

  .summary-item.healthy {
    border-color: rgba(34, 197, 94, 0.15);
    background: rgba(240, 253, 244, 0.95);
  }

  .source-item,
  .table-row,
  .correlation-title {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
  }

  .source-item p,
  .table-row p,
  .correlation-card p,
  .cluster-card li,
  .predictive-card li,
  .bullet-card li,
  .briefing-panel li {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.55;
  }

  .source-item span {
    border-radius: 999px;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 800;
    border: 1px solid transparent;
  }

  .source-item span.up {
    color: #166534;
    background: #ecfdf5;
    border-color: #bbf7d0;
  }

  .source-item span.down {
    color: #b91c1c;
    background: #fef2f2;
    border-color: #fecaca;
  }

  .correlation-card ul,
  .cluster-card ul,
  .predictive-card ul,
  .bullet-card ul,
  .briefing-panel ul {
    margin: 8px 0 0;
    padding-left: 18px;
  }

  .dual-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .conclusion-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .security-score {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    font-size: 12px;
  }

  .security-score strong {
    font-size: 13px;
  }

  .primary-btn {
    border: 0;
    border-radius: 12px;
    background: #2563eb;
    color: white;
    padding: 10px 14px;
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;
    box-shadow: 0 8px 18px rgba(37, 99, 235, 0.18);
  }

  @media (max-width: 1100px) {
    .top-metrics,
    .briefing-grid,
    .dual-grid,
    .conclusion-grid {
      grid-template-columns: 1fr;
    }

    .wide {
      grid-column: auto;
    }
  }
</style>
