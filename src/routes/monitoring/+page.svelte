<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '$lib/components/AppShell.svelte';
  import OpsHero from '$lib/components/ops/OpsHero.svelte';
  import OpsPanel from '$lib/components/ops/OpsPanel.svelte';
  import SummaryCard from '$lib/components/ops/SummaryCard.svelte';
  import type { PageData } from './$types';
  import type { ZabbixVpnCentersResult } from '$lib/server/zabbix';

  let { data }: { data: PageData } = $props();

  const shell = $derived(data.opsShell);
  const profileName = $derived(shell?.user?.displayName || 'Ops Team');
  const profileEmail = $derived(shell?.user?.email ?? 'Administrator');
  const profileAvatarUrl = $derived(shell?.user?.avatarUrl ?? '');
  const profileInitials = $derived((shell?.user?.displayName || shell?.user?.email || 'IT').slice(0, 2).toUpperCase());

  let vpnCenters = $state<ZabbixVpnCentersResult>({ connected: false, centers: [] });
  let vpnLoading = $state(true);

  onMount(async () => {
    try {
      const response = await fetch('/monitoring/vpn-centers');
      vpnCenters = await response.json();
    } catch (error) {
      vpnCenters = {
        connected: false,
        centers: [],
        error: error instanceof Error ? error.message : 'VPN centers failed'
      };
    } finally {
      vpnLoading = false;
    }
  });

  const vpnOnlineCount = $derived(vpnCenters.centers.filter((center) => center.status === 'online').length);
  const vpnTotalCount = $derived(vpnCenters.centers.length);

  const connectionCards = $derived([
    { label: 'WS Connection', value: '—', hint: 'Belum dikonfigurasi', tone: 'blue', icon: 'WS' },
    { label: 'API Connection', value: '—', hint: 'Belum dikonfigurasi', tone: 'orange', icon: 'AP' },
    {
      label: 'VPN Tunnel',
      value: `${vpnOnlineCount}/${vpnTotalCount}`,
      hint: vpnLoading ? 'Loading SNMP...' : vpnCenters.connected ? 'SNMP Mikrotik' : 'Zabbix unreachable',
      tone: vpnOnlineCount === vpnTotalCount ? 'green' : 'red',
      icon: 'VP'
    }
  ]);

  function formatCenterStatus(status: string): string {
    if (status === 'online') return 'Online';
    if (status === 'offline') return 'Offline';
    if (status === 'not-found') return 'Not found';
    return 'Unknown';
  }
</script>

<svelte:head>
  <title>Monitoring · IT Operations Hub</title>
</svelte:head>

<AppShell
  activePath="/monitoring"
  alertCount={shell?.alertCount ?? 0}
  alertProblems={shell?.alertProblems ?? []}
  alertConnected={shell?.alertConnected ?? false}
  profileName={profileName}
  profileEmail={profileEmail}
  profileAvatarUrl={profileAvatarUrl}
  profileInitials={profileInitials}
>
  <OpsHero
    kicker="Monitoring"
    title="Connection Monitoring"
    description="Workspace untuk memantau koneksi WS, API, dan VPN. Panel masih kosong sampai sumber data dikoneksikan."
    syncText="Last sync pending"
    actionLabel="Configure source"
  />

  <section class="summary-grid" aria-label="Connection summary">
    {#each connectionCards as card}
      <SummaryCard label={card.label} value={card.value} hint={card.hint} tone={card.tone} icon={card.icon} />
    {/each}
  </section>

  <section class="dashboard-grid">
    <OpsPanel title="WS Connection" subtitle="WebSocket endpoint dan status realtime" badge="Empty">
      <div class="empty-block">
        <strong>Belum ada data</strong>
        <p>Siapkan endpoint atau collector terlebih dahulu untuk mulai menampilkan status koneksi.</p>
      </div>
      <div class="metric-list">
        <div class="metric-row"><span>Endpoint belum diisi</span><strong>—</strong></div>
        <div class="metric-row"><span>Last heartbeat belum tersedia</span><strong>—</strong></div>
        <div class="metric-row"><span>Reconnect count belum tersedia</span><strong>—</strong></div>
      </div>
    </OpsPanel>

    <OpsPanel title="API Connection" subtitle="Health check API internal dan external dependency" badge="Empty">
      <div class="empty-block">
        <strong>Belum ada data</strong>
        <p>Siapkan endpoint atau collector terlebih dahulu untuk mulai menampilkan status koneksi.</p>
      </div>
      <div class="metric-list">
        <div class="metric-row"><span>Base URL belum diisi</span><strong>—</strong></div>
        <div class="metric-row"><span>Latency belum tersedia</span><strong>—</strong></div>
        <div class="metric-row"><span>Response code belum tersedia</span><strong>—</strong></div>
      </div>
    </OpsPanel>

    <OpsPanel title="VPN Connection" subtitle="SNMP Mikrotik per center" badge={vpnLoading ? 'Loading' : vpnCenters.connected ? 'SNMP' : 'Disconnected'}>
      <a class="panel-view-all" href="/vpn-connection">View all</a>

      {#if vpnLoading}
        <div class="empty-block">
          <strong>Loading VPN center</strong>
          <p>Data SNMP Mikrotik sedang dimuat terpisah agar halaman Monitoring lebih cepat.</p>
        </div>
      {:else if vpnCenters.error}
        <div class="empty-block warning">
          <strong>Zabbix VPN check gagal</strong>
          <p>{vpnCenters.error}</p>
        </div>
      {/if}

      <div class="vpn-center-list">
        {#each vpnCenters.centers as center}
          <article class="vpn-center {center.status}">
            <div class="vpn-status-dot"></div>
            <div class="vpn-center-main">
              <div class="vpn-center-title">
                <strong>{center.label}</strong>
                <span>{formatCenterStatus(center.status)}</span>
              </div>
              <p>{center.hostName ?? center.host ?? 'Mikrotik host belum ditemukan'}</p>
              <div class="vpn-meta">
                <span>SNMP: {center.snmpAvailable === true ? 'Available' : center.snmpAvailable === false ? 'Unavailable' : 'Unknown'}</span>
                <span>IP: {center.interfaces[0] ?? '—'}</span>
              </div>
              {#if center.lastItemName}
                <div class="vpn-last-item">{center.lastItemName}: {center.lastValue ?? '—'}</div>
              {/if}
            </div>
            <div class="vpn-counts">
              <strong>{center.activeItemCount}</strong>
              <span>active / {center.itemCount}</span>
            </div>
          </article>
        {/each}
      </div>
    </OpsPanel>
  </section>
</AppShell>

<style>
  .summary-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 16px;
  }

  .summary-grid :global(.summary-card:nth-child(1)) { animation-delay: 0.04s; }
  .summary-grid :global(.summary-card:nth-child(2)) { animation-delay: 0.08s; }
  .summary-grid :global(.summary-card:nth-child(3)) { animation-delay: 0.12s; }

  .dashboard-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    align-items: start;
  }

  .dashboard-grid :global(.panel:nth-child(1)) { animation-delay: 0.08s; }
  .dashboard-grid :global(.panel:nth-child(2)) { animation-delay: 0.12s; }
  .dashboard-grid :global(.panel:nth-child(3)) { animation-delay: 0.16s; }

  .empty-block {
    border: 1px dashed var(--ops-border);
    border-radius: 14px;
    background: var(--ops-surface-muted);
    padding: 16px;
    margin-bottom: 12px;
  }

  .empty-block strong {
    display: block;
    margin-bottom: 4px;
    font-size: 13px;
  }

  .empty-block p {
    margin: 0;
    color: var(--ops-secondary);
    font-size: 13px;
  }

  .metric-list {
    display: grid;
    gap: 8px;
  }

  .metric-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid var(--ops-border-soft);
    padding: 9px 0;
    color: var(--ops-secondary);
    font-size: 12px;
  }

  .metric-row strong {
    color: var(--ops-muted);
    font-size: 13px;
  }

  .panel-view-all {
    display: inline-flex;
    margin: -4px 0 12px;
    color: #2563eb;
    font-size: 12px;
    font-weight: 900;
    text-decoration: none;
  }

  .panel-view-all:hover {
    text-decoration: underline;
  }

  .vpn-center-list {
    display: grid;
    gap: 10px;
  }

  .vpn-center {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 10px;
    align-items: start;
    border: 1px solid var(--ops-border-soft);
    border-radius: 14px;
    background: var(--ops-surface-muted);
    padding: 12px;
  }

  .vpn-status-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: #94a3b8;
    margin-top: 4px;
  }

  .vpn-center.online .vpn-status-dot {
    background: #22c55e;
    box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.14);
  }

  .vpn-center.offline .vpn-status-dot {
    background: #ef4444;
    box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.12);
  }

  .vpn-center.not-found .vpn-status-dot,
  .vpn-center.unknown .vpn-status-dot {
    background: #f97316;
    box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.12);
  }

  .vpn-center-main {
    min-width: 0;
  }

  .vpn-center-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .vpn-center-title strong {
    color: var(--ops-text);
    font-size: 13px;
  }

  .vpn-center-title span {
    border-radius: 999px;
    background: var(--ops-surface);
    color: var(--ops-secondary);
    padding: 3px 7px;
    font-size: 10px;
    font-weight: 900;
  }

  .vpn-center.online .vpn-center-title span {
    color: #15803d;
    background: #dcfce7;
  }

  .vpn-center.offline .vpn-center-title span {
    color: #b91c1c;
    background: #fee2e2;
  }

  .vpn-center p {
    margin: 4px 0 0;
    overflow: hidden;
    color: var(--ops-secondary);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .vpn-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  .vpn-meta span,
  .vpn-last-item {
    border-radius: 999px;
    background: var(--ops-surface);
    color: var(--ops-secondary);
    padding: 4px 7px;
    font-size: 10px;
    font-weight: 800;
  }

  .vpn-last-item {
    width: fit-content;
    max-width: 100%;
    overflow: hidden;
    margin-top: 7px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .vpn-counts {
    text-align: right;
  }

  .vpn-counts strong {
    display: block;
    color: var(--ops-text);
    font-size: 20px;
    line-height: 1;
  }

  .vpn-counts span {
    display: block;
    margin-top: 3px;
    color: var(--ops-muted);
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
  }

  .empty-block.warning {
    border-color: #fed7aa;
    background: #fff7ed;
  }

  @media (max-width: 1180px) {
    .dashboard-grid,
    .summary-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
