<script lang="ts">
  import AppShell from '$lib/components/AppShell.svelte';
  import OpsHero from '$lib/components/ops/OpsHero.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const shell = $derived(data.opsShell);
  const profileName = $derived(shell?.user?.displayName || 'Ops Team');
  const profileEmail = $derived(shell?.user?.email ?? 'Administrator');
  const profileAvatarUrl = $derived(shell?.user?.avatarUrl ?? '');
  const profileInitials = $derived((shell?.user?.displayName || shell?.user?.email || 'IT').slice(0, 2).toUpperCase());

  function statusLabel(status: string): string {
    if (status === 'active') return 'Active';
    if (status === 'inactive') return 'Inactive';
    if (status === 'online') return 'Online';
    if (status === 'offline') return 'Offline';
    if (status === 'not-found') return 'Not found';
    return 'Unknown';
  }

  function formatBps(value: number | null): string {
    if (value === null || !Number.isFinite(value)) return '—';
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} Mbps`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)} Kbps`;
    return `${value.toFixed(0)} bps`;
  }
</script>

<svelte:head>
  <title>VPN Connection · IT Operations Hub</title>
</svelte:head>

<AppShell
  activePath="/vpn-connection"
  alertCount={shell?.alertCount ?? 0}
  alertProblems={shell?.alertProblems ?? []}
  alertConnected={shell?.alertConnected ?? false}
  profileName={profileName}
  profileEmail={profileEmail}
  profileAvatarUrl={profileAvatarUrl}
  profileInitials={profileInitials}
>
  <OpsHero
    kicker="VPN Connection"
    title="Mikrotik VPN Interfaces"
    description="Daftar interface VPN L2TP/PPTP per center dari SNMP Mikrotik di Zabbix."
    syncText={data.vpnInterfaces.connected ? 'SNMP data from Zabbix' : 'Zabbix disconnected'}
  />

  {#if data.vpnInterfaces.error}
    <section class="error-panel">
      <strong>Gagal mengambil data VPN</strong>
      <p>{data.vpnInterfaces.error}</p>
    </section>
  {/if}

  <section class="center-grid">
    {#each data.vpnInterfaces.centers as center}
      <article class="center-table-card">
        <div class="table-header">
          <div>
            <div class="center-kicker">{center.hostName ?? center.host ?? 'Host belum ditemukan'}</div>
            <h2>{center.label}</h2>
          </div>
          <span class="center-status {center.status}">{statusLabel(center.status)}</span>
        </div>

        <div class="center-meta">
          <span>SNMP: {center.snmpAvailable === true ? 'Available' : center.snmpAvailable === false ? 'Unavailable' : 'Unknown'}</span>
          <span>IP: {center.interfaces[0] ?? '—'}</span>
          <span>Total: {center.vpnInterfaces.length}</span>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Interface</th>
                <th>Type</th>
                <th>Status</th>
                <th>In</th>
                <th>Out</th>
                <th>SNMP Status</th>
              </tr>
            </thead>
            <tbody>
              {#if center.vpnInterfaces.length > 0}
                {#each center.vpnInterfaces as vpn}
                  <tr>
                    <td>
                      <strong>{vpn.name}</strong>
                      <small>{vpn.key}</small>
                    </td>
                    <td><span class="type-pill {vpn.type}">{vpn.type.toUpperCase()}</span></td>
                    <td><span class="row-status {vpn.status}">{statusLabel(vpn.status)}</span></td>
                    <td>{formatBps(vpn.inBps)}</td>
                    <td>{formatBps(vpn.outBps)}</td>
                    <td>{vpn.statusValue ?? '—'}</td>
                  </tr>
                {/each}
              {:else}
                <tr>
                  <td colspan="6" class="empty-cell">Belum ada item interface L2TP/PPTP yang cocok di Zabbix.</td>
                </tr>
              {/if}
            </tbody>
          </table>
        </div>
      </article>
    {/each}
  </section>
</AppShell>

<style>
  .error-panel,
  .center-table-card {
    border: 1px solid var(--ops-border);
    border-radius: 16px;
    background: var(--ops-surface);
    box-shadow: 0 1px 2px var(--ops-shadow);
  }

  .error-panel {
    margin-bottom: 16px;
    padding: 14px;
    border-color: #fed7aa;
    background: #fff7ed;
  }

  .error-panel strong {
    color: #c2410c;
    font-size: 13px;
  }

  .error-panel p {
    margin: 4px 0 0;
    color: #9a3412;
    font-size: 12px;
  }

  .center-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .center-table-card {
    overflow: hidden;
    animation: panelIn 0.42s ease both;
  }

  .table-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 16px;
    border-bottom: 1px solid var(--ops-border-soft);
  }

  .center-kicker {
    color: var(--ops-secondary);
    font-size: 11px;
    font-weight: 800;
  }

  h2 {
    margin: 4px 0 0;
    color: var(--ops-text);
    font-size: 18px;
    letter-spacing: -0.03em;
  }

  .center-status,
  .row-status,
  .type-pill {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 4px 8px;
    font-size: 10px;
    font-weight: 900;
    white-space: nowrap;
  }

  .center-status.online,
  .row-status.active {
    color: #15803d;
    background: #dcfce7;
  }

  .center-status.offline,
  .row-status.inactive {
    color: #b91c1c;
    background: #fee2e2;
  }

  .center-status.unknown,
  .center-status.not-found,
  .row-status.unknown {
    color: #c2410c;
    background: #ffedd5;
  }

  .center-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--ops-border-soft);
  }

  .center-meta span {
    border-radius: 999px;
    background: var(--ops-surface-muted);
    color: var(--ops-secondary);
    padding: 5px 8px;
    font-size: 11px;
    font-weight: 800;
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    border-bottom: 1px solid var(--ops-border-soft);
    padding: 11px 12px;
    text-align: left;
    vertical-align: top;
  }

  th {
    color: var(--ops-secondary);
    background: var(--ops-surface-muted);
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  td {
    color: var(--ops-text);
    font-size: 12px;
  }

  td strong,
  td small {
    display: block;
  }

  td small {
    margin-top: 3px;
    color: var(--ops-muted);
    font-size: 10px;
    word-break: break-all;
  }

  .type-pill.l2tp {
    color: #2563eb;
    background: #dbeafe;
  }

  .type-pill.pptp {
    color: #7c3aed;
    background: #ede9fe;
  }

  .type-pill.other {
    color: #64748b;
    background: #f1f5f9;
  }

  .empty-cell {
    color: var(--ops-secondary);
    font-weight: 800;
    text-align: center;
  }

  @keyframes panelIn {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.99);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @media (max-width: 1180px) {
    .center-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
