<script lang="ts">
  import { onMount } from 'svelte';
  import SupportChat from '$lib/components/SupportChat.svelte';
  import AppShell from '$lib/components/AppShell.svelte';
  import OpsHero from '$lib/components/ops/OpsHero.svelte';
  import SummaryCard from '$lib/components/ops/SummaryCard.svelte';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const today = new Intl.DateTimeFormat('en', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date());

  let showCreateForm = $state(false);
  let showCreateMeetingForm = $state(false);
  let showCreateDnsForm = $state(false);
  let profileEditorOpen = $state(false);
  let aboutOpen = $state(false);
  let incidents = $state<PageData['incidents']>([]);
  let incidentsInitialized = $state(false);
  let goticketConnected = $state(true);
  let goticketLoading = $state(false);
  let selectedIncident = $state<PageData['incidents'][0] | null>(null);
  let dnsReconnectLoading = $state(false);

  $effect(() => {
    if (!incidentsInitialized) {
      incidents = data.incidents;
      incidentsInitialized = true;
    }
  });

  onMount(() => {
    void refreshIncidents();

    const interval = window.setInterval(() => {
      void refreshIncidents();
    }, 30_000);

    return () => window.clearInterval(interval);
  });

  async function refreshIncidents() {
    goticketLoading = true;

    try {
      const response = await fetch('/goticket/incidents');
      if (!response.ok) {
        goticketConnected = false;
        return;
      }

      const result = (await response.json()) as { connected?: boolean; incidents?: typeof data.incidents };
      goticketConnected = result.connected ?? true;
      incidents = result.incidents ?? [];
    } catch {
      goticketConnected = false;
    } finally {
      goticketLoading = false;
    }
  }

  const shellUser = $derived(data.opsShell?.user ?? data.user);
  const profileInitials = $derived((shellUser?.displayName || shellUser?.email || 'IT').slice(0, 2).toUpperCase());
  const profileName = $derived(shellUser?.displayName || 'Ops Team');
  const profileAbout = $derived(shellUser?.about || 'No profile about added yet.');

  const navItems = [
    { label: 'Overview', href: '/', icon: 'O' },
    { label: 'Monitoring', href: '/monitoring', icon: 'M' },
    { label: 'Closingan', href: '/closingan', icon: 'C' }
  ];

  const dnsUpCount = $derived(data.uptimeKumaDnsMonitors.monitors.filter((monitor) => monitor.status === 'up').length);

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

  const summaryCards = $derived([
    { label: 'Updates Today', value: String(data.updates.length), hint: 'From live update log', tone: 'blue', icon: 'Activity' },
    { label: 'Meetings / UAT', value: String(data.meetings.length), hint: 'Top 3 upcoming', tone: 'orange', icon: 'Calendar' },
    { label: 'DNS Records', value: `${dnsUpCount}/${data.uptimeKumaDnsMonitors.monitors.length}`, hint: data.uptimeKumaDnsMonitors.connected ? 'DNS up' : 'Kuma unreachable', tone: dnsUpCount === data.uptimeKumaDnsMonitors.monitors.length ? 'green' : 'orange', icon: 'Globe' },
    { label: 'Open Incident', value: String(incidents.length), hint: incidents.length ? 'From GoTicket' : 'No open incidents', tone: 'red', icon: 'Alert' },
    { label: 'Zabbix Hosts', value: `${data.zabbix.availableHostCount}/${data.zabbix.hostCount}`, hint: data.zabbix.connected ? 'Available hosts' : 'Zabbix disconnected', tone: data.zabbix.availableHostCount === data.zabbix.hostCount ? 'green' : 'orange', icon: 'Monitor' }
  ]);

  const updates = $derived(data.updates);
  const meetings = $derived(data.meetings);
  const dnsRecords = $derived(data.uptimeKumaDnsMonitors.monitors);
  const dnsAlerts = $derived(data.opsShell?.dnsAlerts ?? dnsRecords
    .filter((record) => record.status === 'down' || (record.responseTime !== undefined && record.responseTime >= 100))
    .map((record) => ({
      monitorId: record.monitorId,
      hostname: record.hostname,
      name: record.name,
      type: record.type,
      port: record.port,
      status: record.status,
      responseTime: record.responseTime,
      reason: record.status === 'down' ? 'rto' : 'high-ping',
      message: record.status === 'down' ? `${record.hostname} RTO / down` : `${record.hostname} ping ${record.responseTime}ms ≥ 100ms`,
      clock: new Date().toISOString()
    }))
  );

  const dnsAlertsOverview = $derived([...dnsAlerts].sort((a, b) => {
    const priority: Record<string, number> = { 'ssl-expiring': 0, rto: 1, 'high-ping': 2 };
    const aP = priority[a.reason] ?? 9;
    const bP = priority[b.reason] ?? 9;
    if (aP !== bP) return aP - bP;
    return new Date(b.clock).getTime() - new Date(a.clock).getTime();
  }));

  async function reconnectUptimeKuma(): Promise<void> {
    dnsReconnectLoading = true;
    try {
      const response = await fetch('/dns-records/reconnect', { method: 'POST' });
      if (!response.ok) throw new Error('Reconnect failed');
      location.reload();
    } catch {
      dnsReconnectLoading = false;
    }
  }

  const zabbixLogText = (problem: PageData['zabbix']['problems'][number]): string => `${problem.name} ${problem.hosts.join(' ')}`.toLowerCase();

  function isNetworkProblem(problem: PageData['zabbix']['problems'][number]): boolean {
    const text = zabbixLogText(problem);
    return /(network|net|traffic|link|wan|latency|packet|interface|throughput|drop|error|ping)/i.test(text);
  }

  function isDiskProblem(problem: PageData['zabbix']['problems'][number]): boolean {
    const text = zabbixLogText(problem);
    return /(disk|filesystem|fs|space|storage|partition|volume|used|90%)/i.test(text);
  }

  function isCpuRamProblem(problem: PageData['zabbix']['problems'][number]): boolean {
    const text = zabbixLogText(problem);
    const cpuRam = /(cpu|memory|ram|swap|load|utilization|vm\.memory|system\.cpu|high cpu|high memory)/i.test(text);
    const excludeNetwork = /(network|net|traffic|link|wan|latency|packet|interface|throughput|drop|error|ping)/i.test(text);
    const excludeDisk = /(disk|filesystem|fs|space|storage|partition|volume|used|90%)/i.test(text);
    return cpuRam && !excludeNetwork && !excludeDisk;
  }

  const zabbixNetworkLogs = $derived(data.zabbix.problems.filter(isNetworkProblem).slice(0, 3));
  const zabbixDiskLogs = $derived(data.zabbix.problems.filter(isDiskProblem).slice(0, 3));
  const zabbixCpuRamLogs = $derived(data.zabbix.problems.filter(isCpuRamProblem).slice(0, 3));
  const zabbixRows = $derived([
    { title: 'Network Logs', subtitle: 'Network/interface/link related alerts', kicker: '1', tone: 'blue' as const, items: zabbixNetworkLogs },
    { title: 'Disk Logs (>=90%)', subtitle: 'Filesystem capacity / disk pressure alerts', kicker: '2', tone: 'orange' as const, items: zabbixDiskLogs },
    { title: 'CPU & RAM High', subtitle: 'High CPU or memory utilization alerts', kicker: '3', tone: 'red' as const, items: zabbixCpuRamLogs }
  ]);
</script>

<svelte:head>
  <title>IT Operations Hub</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
</svelte:head>

<AppShell
  activePath="/"
  alertCount={data.opsShell?.alertCount ?? data.zabbix.problemCount}
  alertProblems={data.opsShell?.alertProblems ?? data.zabbix.problems.slice(0, 3)}
  alertConnected={data.opsShell?.alertConnected ?? data.zabbix.connected}
  profileName={profileName}
  profileEmail={shellUser?.email ?? 'Administrator'}
  profileAvatarUrl={shellUser?.avatarUrl ?? ''}
  profileInitials={profileInitials}
  onEditProfile={() => (profileEditorOpen = true)}
  onAbout={() => (aboutOpen = true)}
>
      <OpsHero
        kicker="Overview"
        title="IT Operations Hub"
        description="Compact workspace for updates, UAT, services, servers, DNS, incidents, and operational knowledge."
        syncText="Last sync 2m ago"
      >
        <button class="primary-btn" onclick={() => (showCreateForm = !showCreateForm)}>{showCreateForm ? 'Close form' : 'Create update'}</button>
      </OpsHero>

      {#if showCreateForm || form?.message}
        <section class="create-panel panel">
          <div class="panel-header">
            <div>
              <h2>Create Update</h2>
              <p>Add a new operational update to today's log</p>
            </div>
          </div>

          {#if form?.message}
            <p class="form-error">{form.message}</p>
          {/if}

          <form method="POST" action="?/createUpdate" class="update-form">
            <label>
              Title
              <input name="title" value={form?.title ?? ''} placeholder="e.g. DNS API staging changed" required />
            </label>
            <label>
              Category
              <input name="category" value={form?.category ?? 'Infrastructure'} placeholder="Infrastructure" required />
            </label>
            <label>
              PIC
              <input name="author" value={form?.author ?? 'Ops Team'} placeholder="Ops Team" required />
            </label>
            <label>
              Priority
              <select name="priority" value={form?.priority ?? 'Normal'}>
                <option>Low</option>
                <option>Normal</option>
                <option>High</option>
              </select>
            </label>
            <label class="form-wide">
              Details
              <textarea name="details" rows="3" placeholder="What changed, why, and any verification notes...">{form?.details ?? ''}</textarea>
            </label>
            <div class="form-actions">
              <button type="button" class="secondary-btn" onclick={() => (showCreateForm = false)}>Cancel</button>
              <button type="submit" class="primary-btn">Save update</button>
            </div>
          </form>
        </section>
      {/if}

      <section class="summary-grid" aria-label="Summary cards">
        {#each summaryCards as card}
          <SummaryCard label={card.label} value={card.value} hint={card.hint} tone={card.tone} icon={card.icon} />
        {/each}
      </section>

      <section class="dashboard-grid">
        <article class="panel updates-panel">
          <div class="panel-header">
            <div>
              <h2>Today's Updates</h2>
              <p>Latest operational changes</p>
            </div>
            <a href="/">View all</a>
          </div>
          <div class="activity-list">
            {#if updates.length > 0}
              {#each updates as update}
                <a class="activity-item" href={`/updates/${update.id}`}>
                  <span class="activity-dot"></span>
                  <div>
                    <strong>{update.title}</strong>
                    <p>{update.category} · {update.author} · {update.priority}</p>
                  </div>
                </a>
              {/each}
            {:else}
              <div class="empty-state">
                <strong>No updates today</strong>
                <p>Create the first operational update for this workspace.</p>
              </div>
            {/if}
          </div>
        </article>

        <article class="panel meetings-panel">
          <div class="panel-header">
            <div>
              <h2>Meetings / UAT</h2>
              <p>Upcoming meetings (top 3)</p>
            </div>
            <div style="display: flex; gap: 10px;">
              <a href="/meetings">View all</a>
              <button class="link-btn" onclick={() => (showCreateMeetingForm = !showCreateMeetingForm)}>{showCreateMeetingForm ? '✕' : '+'}</button>
            </div>
          </div>
          <div class="activity-list">
            {#if meetings.length > 0}
              {#each meetings as meeting}
                <div class="meeting-item">
                  <span class="meeting-status" class:in-progress={meeting.status === 'in progress'} class:scheduled={meeting.status === 'scheduled'} class:postponed={meeting.status === 'postponed'}>
                    {meeting.status}
                  </span>
                  <div>
                    <strong>{meeting.title}</strong>
                    <p>{meeting.pic} · {new Date(meeting.scheduled_at).toLocaleDateString('id')} {new Date(meeting.scheduled_at).toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>
              {/each}
            {:else}
              <div class="empty-state">
                <strong>No meetings scheduled</strong>
                <p>Create a new meeting or UAT session.</p>
              </div>
            {/if}
          </div>
        </article>

        <article class="panel dns-panel">
          <div class="panel-header">
            <div>
              <h2>DNS Records</h2>
              <p>{dnsAlerts.length ? `${dnsAlerts.length} alert log from Uptime Kuma` : 'Read-only monitors from Uptime Kuma'}</p>
            </div>
            <div style="display: flex; gap: 10px; align-items: center;">
              <a href="/dns-records">View all</a>
              <button class="refresh-btn dns-reconnect-btn" onclick={() => void reconnectUptimeKuma()} disabled={dnsReconnectLoading} type="button" aria-label="Reconnect Uptime Kuma" title="Reconnect Uptime Kuma">
                {dnsReconnectLoading ? '…' : '↻'}
              </button>
            </div>
          </div>
          <div class="activity-list">
            {#if dnsAlertsOverview.length > 0}
              {#each dnsAlertsOverview.slice(0, 5) as alert}
                <div class="dns-item alert-log">
                  <span class="dns-type alert">{alert.reason === 'rto' ? 'RTO' : alert.reason === 'ssl-expiring' ? 'SSL' : 'PING'}</span>
                  <div>
                    <strong>{alert.hostname}</strong>
                    <p>{alert.message} · {formatRelativeAlertTime(alert.clock)}</p>
                  </div>
                  <span class="kuma-status down" title={alert.responseTime ? `${alert.responseTime}ms` : 'RTO'}>
                    {alert.status}{alert.responseTime ? ` · ${alert.responseTime}ms` : ''}
                  </span>
                </div>
              {/each}
            {:else if dnsRecords.length > 0}
              {#each dnsRecords.slice(0, 5) as record}
                <div class="dns-item">
                  <span class="dns-type">{record.type}</span>
                  <div>
                    <strong>{record.hostname}</strong>
                    <p>{record.name}</p>
                  </div>
                  <span class="kuma-status" class:up={record.status === 'up'} class:down={record.status === 'down'} class:pending={record.status === 'pending'} title={record.responseTime ? `${record.responseTime}ms` : 'No response time'}>
                    {record.status}{record.responseTime ? ` · ${record.responseTime}ms` : ''}
                  </span>
                </div>
              {/each}
            {:else}
              <div class="empty-state">
                <strong>No DNS records</strong>
                <p>Add a new DNS record.</p>
              </div>
            {/if}
          </div>
        </article>
      </section>

      <section class="monitoring-grid">
      <section class="zabbix-strip panel compact-monitoring-panel">
        <div class="panel-header">
          <div>
            <h2>Zabbix Monitoring</h2>
            <p>{data.zabbix.connected ? `${data.zabbix.availableHostCount}/${data.zabbix.hostCount} available hosts · ${data.zabbix.problemCount} open problems` : 'Zabbix API not connected'}</p>
          </div>
          <div class="zabbix-actions">
            <a href="/zabbix">View all</a>
            <span class="zabbix-status" class:connected={data.zabbix.connected} class:disconnected={!data.zabbix.connected}>
              <span></span>{data.zabbix.connected ? 'Connected' : 'Disconnected'}
            </span>
            <span class="zabbix-count">{data.zabbix.highProblemCount} high</span>
          </div>
        </div>

        <div class="zabbix-row-list">
          {#each zabbixRows as row}
            <article class="zabbix-row">
              <div class="zabbix-row-head">
                <div>
                  <span class="zabbix-row-kicker">{row.kicker}</span>
                  <strong>{row.title}</strong>
                  <p>{row.subtitle}</p>
                </div>
                <span class="zabbix-row-badge {row.tone}">{row.items.length} logs</span>
              </div>

              {#if row.items.length > 0}
                <div class="zabbix-row-items">
                  {#each row.items as problem}
                    <article class="zabbix-item">
                      <span class="zabbix-severity severity-{problem.severity}">{problem.severityLabel}</span>
                      <div>
                        <strong>{problem.name}</strong>
                        <p>{problem.hosts.join(', ') || 'Unknown host'} · {formatRelativeAlertTime(problem.clock)}</p>
                      </div>
                    </article>
                  {/each}
                </div>
              {:else}
                <div class="empty-state zabbix-empty">
                  <strong>No alerts in this category</strong>
                  <p>Panel akan terisi saat ada problem sesuai kategori log.</p>
                </div>
              {/if}
            </article>
          {/each}
        </div>
      </section>
      <section class="incident-strip panel">
        <div class="panel-header">
          <div>
            <h2>GoTicket Open Incidents</h2>
            <p>{incidents.length ? 'Realtime open incidents from GoTicket' : 'No open incidents or GoTicket currently unreachable'}</p>
          </div>
          <div class="incident-actions">
            <span class="goticket-status" class:connected={goticketConnected} class:disconnected={!goticketConnected}>
              <span></span>{goticketConnected ? 'Connected' : 'Disconnected'}
            </span>
            <span class="incident-count">{incidents.length} open</span>
            <button class="refresh-btn" onclick={() => void refreshIncidents()} disabled={goticketLoading} aria-label="Refresh GoTicket incidents" title="Refresh incidents">
              {goticketLoading ? '…' : '↻'}
            </button>
          </div>
        </div>

        {#if incidents.length > 0}
          <div class="incident-list">
            {#each incidents.slice(0, 5) as incident}
              <button class="incident-item" onclick={() => (selectedIncident = incident)} type="button">
                <span class="incident-priority {incident.priority}">{incident.priority}</span>
                <div>
                  <strong>{incident.ticketNumber} · {incident.title}</strong>
                  <p>{incident.organization} · {incident.center} · {incident.creator}</p>
                </div>
                <span>{formatRelativeAlertTime(incident.createdAt)}</span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="empty-state">
            <strong>No open incidents</strong>
            <p>If this looks incorrect, please check GoTicket connection or credentials.</p>
          </div>
        {/if}
      </section>
      </section>


  {#if selectedIncident}
    <div class="modal-backdrop" role="presentation" onclick={() => (selectedIncident = null)}>
      <div class="profile-modal incident-modal" role="dialog" aria-modal="true" aria-label="Incident detail" tabindex="-1" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()}>
        <div class="modal-header">
          <div>
            <strong>{selectedIncident.ticketNumber}</strong>
            <span>{selectedIncident.title}</span>
          </div>
          <button onclick={() => (selectedIncident = null)} aria-label="Close incident detail">×</button>
        </div>

        <div class="incident-detail">
          <div class="incident-detail-row">
            <span>Priority</span>
            <strong class="incident-priority {selectedIncident.priority}">{selectedIncident.priority}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Status</span>
            <strong>{selectedIncident.status}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Application</span>
            <strong>{selectedIncident.appName}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Organization</span>
            <strong>{selectedIncident.organization}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Center</span>
            <strong>{selectedIncident.center}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Reporter</span>
            <strong>{selectedIncident.creator}</strong>
          </div>
          <div class="incident-detail-row">
            <span>Created</span>
            <strong>{new Date(selectedIncident.createdAt).toLocaleString('id')}</strong>
          </div>
          <div class="incident-detail-row">
            <span>SLA Response</span>
            <strong>{selectedIncident.slaResponseDeadline ? new Date(selectedIncident.slaResponseDeadline).toLocaleString('id') : '-'}</strong>
          </div>
          <div class="incident-description">
            <span>Description</span>
            <p>{selectedIncident.description || 'No description provided.'}</p>
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if profileEditorOpen}
    <div class="modal-backdrop" role="presentation" onclick={() => (profileEditorOpen = false)}>
      <div class="profile-modal" role="dialog" aria-modal="true" aria-label="Edit profile" tabindex="-1" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()}>
        <div class="modal-header">
          <div>
            <strong>Edit Profile</strong>
            <span>Update your internal profile information</span>
          </div>
          <button onclick={() => (profileEditorOpen = false)} aria-label="Close profile editor">×</button>
        </div>

        <form method="POST" action="?/updateProfile" class="profile-form">
          <label>
            Display name
            <input name="displayName" value={data.user?.displayName ?? ''} placeholder="Ops Team" />
          </label>
          <label>
            Profile photo URL
            <input name="avatarUrl" value={data.user?.avatarUrl ?? ''} placeholder="https://example.com/avatar.png" />
          </label>
          <label>
            About
            <textarea name="about" rows="4" placeholder="Short profile description...">{data.user?.about ?? ''}</textarea>
          </label>
          <div class="form-actions">
            <button type="button" class="secondary-btn" onclick={() => (profileEditorOpen = false)}>Cancel</button>
            <button type="submit" class="primary-btn">Save profile</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if aboutOpen}
    <div class="modal-backdrop" role="presentation" onclick={() => (aboutOpen = false)}>
      <div class="profile-modal" role="dialog" aria-modal="true" aria-label="Profile about" tabindex="-1" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()}>
        <div class="modal-header">
          <div>
            <strong>About</strong>
            <span>{profileName}</span>
          </div>
          <button onclick={() => (aboutOpen = false)} aria-label="Close about">×</button>
        </div>
        <p class="about-text">{profileAbout}</p>
      </div>
    </div>
  {/if}

  {#if showCreateMeetingForm}
    <div class="modal-backdrop" role="presentation" onclick={() => (showCreateMeetingForm = false)}>
      <div class="profile-modal" role="dialog" aria-modal="true" aria-label="Create meeting" tabindex="-1" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()}>
        <div class="modal-header">
          <div>
            <strong>Create Meeting</strong>
            <span>Add a new meeting or UAT session</span>
          </div>
          <button onclick={() => (showCreateMeetingForm = false)} aria-label="Close meeting form">×</button>
        </div>

        {#if form?.message && form?.pic !== undefined}
          <p class="form-error" style="margin: 0 0 14px; padding: 10px; background: #fee2e2; color: #991b1b; border-radius: 10px; font-size: 13px;">{form.message}</p>
        {/if}

        <form method="POST" action="?/createMeeting" class="profile-form">
          <label>
            Title
            <input name="title" value={form?.title ?? ''} placeholder="e.g. Q1 UAT Sign-off" required />
          </label>
          <label>
            Scheduled Date & Time
            <input name="scheduled_at" type="datetime-local" value={form?.scheduled_at ?? ''} required />
          </label>
          <label>
            Person In Charge
            <input name="pic" value={form?.pic ?? 'Ops Team'} placeholder="Ops Team" />
          </label>
          <label>
            Status
            <select name="status" value={form?.status ?? 'scheduled'}>
              <option>scheduled</option>
              <option>in progress</option>
              <option>passed</option>
              <option>failed</option>
              <option>postponed</option>
            </select>
          </label>
          <label>
            Attendees
            <input name="attendees" value={form?.attendees ?? ''} placeholder="e.g. Adit, Bima, QA Team" />
          </label>
          <label>
            Notes
            <textarea name="notes" rows="2" placeholder="Meeting details, requirements, or notes...">{form?.notes ?? ''}</textarea>
          </label>
          <div class="form-actions">
            <button type="button" class="secondary-btn" onclick={() => (showCreateMeetingForm = false)}>Cancel</button>
            <button type="submit" class="primary-btn">Save meeting</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if showCreateDnsForm}
    <div class="modal-backdrop" role="presentation" onclick={() => (showCreateDnsForm = false)}>
      <div class="profile-modal" role="dialog" aria-modal="true" aria-label="Create DNS record" tabindex="-1" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()}>
        <div class="modal-header">
          <div>
            <strong>Create DNS Record</strong>
            <span>Add a new DNS record</span>
          </div>
          <button onclick={() => (showCreateDnsForm = false)} aria-label="Close DNS form">×</button>
        </div>

        <form method="POST" action="?/createDnsRecord" class="profile-form">
          <label>
            Domain
            <input name="domain" placeholder="e.g. api.example.com" required />
          </label>
          <label>
            Record Type
            <select name="record_type" required>
              <option value="A">A</option>
              <option value="AAAA">AAAA</option>
              <option value="CNAME">CNAME</option>
              <option value="MX">MX</option>
              <option value="NS">NS</option>
              <option value="TXT">TXT</option>
              <option value="SRV">SRV</option>
            </select>
          </label>
          <label>
            Value
            <input name="value" placeholder="e.g. 192.168.1.100" required />
          </label>
          <label>
            TTL (seconds)
            <input name="ttl" type="number" value="3600" min="60" />
          </label>
          <label>
            Status
            <select name="status">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </label>
          <label>
            Priority (for MX/SRV)
            <input name="priority" type="number" placeholder="e.g. 10" />
          </label>
          <label>
            Notes
            <textarea name="notes" rows="2" placeholder="Notes about this record..."></textarea>
          </label>
          <div class="form-actions">
            <button type="button" class="secondary-btn" onclick={() => (showCreateDnsForm = false)}>Cancel</button>
            <button type="submit" class="primary-btn">Save record</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  <SupportChat />
</AppShell>

<style>
  :global(body) {
    background: #ffffff;
  }

  .primary-btn,
  .secondary-btn {
    border: 0;
    border-radius: 12px;
    padding: 10px 14px;
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .primary-btn {
    background: #2563eb;
    color: white;
    box-shadow: 0 8px 18px rgba(37, 99, 235, 0.18);
  }

  .secondary-btn {
    background: var(--ops-surface-muted);
    color: var(--ops-secondary);
    border: 1px solid var(--ops-border);
  }

  .create-panel {
    margin-bottom: 16px;
  }

  .update-form {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  .update-form label {
    display: grid;
    gap: 7px;
    color: var(--ops-secondary);
    font-size: 12px;
    font-weight: 800;
  }

  .update-form input,
  .update-form select,
  .update-form textarea {
    width: 100%;
    border: 1px solid var(--ops-border);
    border-radius: 12px;
    background: var(--ops-surface-muted);
    color: var(--ops-text);
    font: inherit;
    font-size: 13px;
    padding: 10px 11px;
    outline: none;
  }

  .update-form textarea {
    resize: vertical;
  }

  .form-wide {
    grid-column: 1 / -1;
  }

  .form-actions {
    grid-column: 1 / -1;
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }

  .form-error {
    margin: 0 0 12px;
    color: #dc2626;
    font-size: 13px;
    font-weight: 800;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 16px;
  }

  .dashboard-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    align-items: start;
  }

  .panel {
    padding: 16px;
    min-width: 0;
    animation: panelIn 0.46s ease both;
  }

  .dashboard-grid .panel {
    padding: 14px;
  }

  .panel:nth-child(1) { animation-delay: 0.08s; }
  .panel:nth-child(2) { animation-delay: 0.12s; }
  .panel:nth-child(3) { animation-delay: 0.16s; }
  .panel:nth-child(4) { animation-delay: 0.2s; }
  .panel:nth-child(5) { animation-delay: 0.24s; }
  .panel:nth-child(6) { animation-delay: 0.28s; }
  .panel:nth-child(7) { animation-delay: 0.32s; }

  .panel.wide {
    grid-column: span 2;
  }

  .panel-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 14px;
  }

  .panel h2 {
    margin: 0;
    font-size: 15px;
    letter-spacing: -0.01em;
  }

  .panel-header p {
    margin-top: 4px;
    color: var(--ops-secondary);
    font-size: 12px;
  }

  .panel-header a {
    color: #2563eb;
    text-decoration: none;
    font-size: 12px;
    font-weight: 800;
  }

  .activity-list {
    display: grid;
    gap: 12px;
  }

  .dashboard-grid .activity-list {
    gap: 8px;
  }

  .activity-item {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 10px;
    background: var(--ops-surface-muted);
    border-radius: 12px;
    border: 1px solid var(--ops-border-soft);
    color: inherit;
    text-decoration: none;
    transition: transform 0.16s ease, border-color 0.16s ease;
  }

  .dashboard-grid .activity-item {
    padding: 9px;
    border-radius: 10px;
  }

  .activity-item:hover {
    transform: translateY(-1px);
    border-color: #bfdbfe;
  }

  .activity-dot {
    margin-top: 7px;
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: #2563eb;
  }

  .activity-item strong {
    font-size: 13px;
  }

  .activity-item p {
    color: var(--ops-secondary);
    font-size: 12px;
    margin-top: 2px;
  }

  .meeting-item {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 10px;
    background: var(--ops-surface-muted);
    border-radius: 12px;
    border: 1px solid var(--ops-border-soft);
  }

  .dashboard-grid .meeting-item {
    padding: 9px;
    border-radius: 10px;
  }

  .meeting-status {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    padding: 4px 7px;
    border-radius: 6px;
    white-space: nowrap;
    margin-top: 3px;
    flex-shrink: 0;
  }

  .meeting-status.in-progress {
    background: #fef3c7;
    color: #92400e;
  }

  .meeting-status.scheduled {
    background: #dbeafe;
    color: #1e40af;
  }

  .meeting-status.postponed {
    background: #fee2e2;
    color: #7f1d1d;
  }

  .meeting-item strong {
    font-size: 13px;
  }

  .meeting-item p {
    color: var(--ops-secondary);
    font-size: 12px;
    margin-top: 2px;
  }

  .dns-item {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
    padding: 9px;
    background: var(--ops-surface-muted);
    border-radius: 10px;
    border: 1px solid var(--ops-border-soft);
    min-width: 0;
  }

  .dashboard-grid .dns-item {
    gap: 7px;
    padding: 8px;
    border-radius: 10px;
  }

  .dns-type {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    padding: 4px 7px;
    border-radius: 6px;
    background: #e0e7ff;
    color: #3730a3;
    white-space: nowrap;
    flex-shrink: 0;
    text-transform: uppercase;
  }

  .dns-type.alert {
    background: #fee2e2;
    color: #991b1b;
  }

  .dns-item.alert-log {
    border-color: #fecaca;
    background: #fff7f7;
  }

  .dns-item > div {
    min-width: 0;
    overflow: hidden;
  }

  .dns-item strong {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    line-height: 1.25;
  }

  .dns-item p {
    color: var(--ops-secondary);
    font-size: 10px;
    margin-top: 1px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dns-status {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    padding: 4px 7px;
    border-radius: 6px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .dns-status.active {
    background: #dcfce7;
    color: #166534;
  }

  .dns-status.pending {
    background: #fef3c7;
    color: #92400e;
  }

  .dns-status.failed {
    background: #fee2e2;
    color: #991b1b;
  }

  .kuma-status {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 72px;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 9px;
    font-weight: 800;
    padding: 4px 6px;
    border-radius: 6px;
    white-space: nowrap;
    background: #f1f5f9;
    color: #475569;
  }

  .kuma-status.up {
    background: #dcfce7;
    color: #166534;
  }

  .kuma-status.down {
    background: #fee2e2;
    color: #991b1b;
  }

  .kuma-status.pending {
    background: #fef3c7;
    color: #92400e;
  }

  .monitoring-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
    margin-top: 16px;
  }

  .zabbix-strip,
  .incident-strip {
    margin-top: 0;
  }

  .compact-monitoring-panel {
    min-width: 0;
  }

  .compact-monitoring-panel .panel-header {
    gap: 10px;
    padding-bottom: 12px;
  }

  .compact-monitoring-panel .panel-header h2 {
    font-size: 15px;
  }

  .compact-monitoring-panel .panel-header p {
    font-size: 11px;
  }

  .zabbix-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .zabbix-status,
  .zabbix-count {
    border-radius: 999px;
    padding: 4px 7px;
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
  }

  .zabbix-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid #bbf7d0;
    background: #f0fdf4;
    color: #166534;
  }

  .zabbix-status.disconnected {
    border-color: #fecaca;
    background: #fef2f2;
    color: #991b1b;
  }

  .zabbix-status > span {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: currentColor;
  }

  .zabbix-count {
    border: 1px solid #fed7aa;
    background: #fff7ed;
    color: #c2410c;
  }

  .zabbix-row-list {
    display: grid;
    gap: 8px;
  }

  .zabbix-row {
    border: 1px solid var(--ops-border-soft);
    border-radius: 10px;
    background: var(--ops-surface-muted);
    padding: 8px;
  }

  .zabbix-row-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: flex-start;
    margin-bottom: 6px;
  }

  .zabbix-row-kicker {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: #dbeafe;
    color: #1d4ed8;
    font-size: 10px;
    font-weight: 900;
    margin-bottom: 3px;
  }

  .zabbix-row strong {
    display: block;
    font-size: 12px;
    letter-spacing: -0.01em;
  }

  .zabbix-row p {
    margin: 1px 0 0;
    color: var(--ops-secondary);
    font-size: 10px;
  }

  .zabbix-row-badge {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 3px 7px;
    font-size: 10px;
    font-weight: 900;
    white-space: nowrap;
  }

  .zabbix-row-badge.blue {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .zabbix-row-badge.orange {
    background: #ffedd5;
    color: #c2410c;
  }

  .zabbix-row-badge.red {
    background: #fee2e2;
    color: #b91c1c;
  }

  .zabbix-row-items {
    display: grid;
    gap: 6px;
  }

  .zabbix-item {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    border: 1px solid var(--ops-border-soft);
    border-radius: 8px;
    background: var(--ops-surface);
    padding: 7px;
  }

  .zabbix-item strong {
    display: block;
    font-size: 11px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .zabbix-item p {
    margin: 1px 0 0;
    color: var(--ops-secondary);
    font-size: 10px;
  }

  .zabbix-empty {
    padding: 10px;
  }

  .zabbix-severity {
    border-radius: 999px;
    padding: 4px 7px;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    background: #f1f5f9;
    color: #475569;
  }

  .zabbix-severity.severity-3 {
    background: #fef3c7;
    color: #92400e;
  }

  .zabbix-severity.severity-4,
  .zabbix-severity.severity-5 {
    background: #fee2e2;
    color: #991b1b;
  }

  .incident-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .goticket-status,
  .incident-count {
    border-radius: 999px;
    padding: 5px 9px;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }

  .goticket-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid #bbf7d0;
    background: #f0fdf4;
    color: #166534;
  }

  .goticket-status.disconnected {
    border-color: #fecaca;
    background: #fef2f2;
    color: #991b1b;
  }

  .goticket-status > span {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: #22c55e;
  }

  .goticket-status.disconnected > span {
    background: #ef4444;
  }

  .incident-count {
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #b91c1c;
  }

  .refresh-btn {
    width: 28px;
    height: 28px;
    border: 1px solid var(--ops-border);
    border-radius: 8px;
    background: var(--ops-surface-muted);
    color: #2563eb;
    cursor: pointer;
    display: grid;
    place-items: center;
    font-size: 15px;
    font-weight: 800;
    transition: all 0.16s ease;
  }

  .refresh-btn:hover:not(:disabled) {
    border-color: #93c5fd;
    background: #dbeafe;
    color: #1e40af;
  }

  .dns-reconnect-btn {
    width: 28px;
    height: 28px;
    border-radius: 8px;
  }

  .refresh-btn:disabled {
    cursor: wait;
    opacity: 0.65;
  }

  .incident-list {
    display: grid;
    gap: 8px;
  }

  .incident-item {
    width: 100%;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--ops-border-soft);
    border-radius: 9px;
    background: var(--ops-surface-muted);
    color: inherit;
    text-align: left;
    padding: 8px;
    cursor: pointer;
    font: inherit;
    transition: transform 0.16s ease, border-color 0.16s ease;
  }

  .incident-item:hover {
    transform: translateY(-1px);
    border-color: #bfdbfe;
  }

  .incident-item strong {
    display: block;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .incident-item p,
  .incident-item > span:last-child {
    margin: 2px 0 0;
    color: var(--ops-secondary);
    font-size: 11px;
  }

  .incident-priority {
    border-radius: 999px;
    padding: 4px 7px;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
  }

  .incident-priority.critical,
  .incident-priority.high {
    background: #fee2e2;
    color: #991b1b;
  }

  .incident-priority.medium {
    background: #fef3c7;
    color: #92400e;
  }

  .incident-priority.low {
    background: #dcfce7;
    color: #166534;
  }

  .incident-modal {
    max-width: 620px;
  }

  .incident-detail {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 16px;
  }

  .incident-detail-row,
  .incident-description {
    border: 1px solid var(--ops-border-soft);
    border-radius: 12px;
    background: var(--ops-surface-muted);
    padding: 12px;
  }

  .incident-detail-row span,
  .incident-description span {
    display: block;
    color: var(--ops-secondary);
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 5px;
  }

  .incident-detail-row strong {
    color: var(--ops-text);
    font-size: 13px;
  }

  .incident-description {
    grid-column: 1 / -1;
  }

  .incident-description p {
    color: var(--ops-secondary);
    font-size: 13px;
    line-height: 1.6;
    margin: 0;
    white-space: pre-wrap;
  }

  .link-btn {
    width: 28px;
    height: 28px;
    border: 1px solid var(--ops-border);
    border-radius: 8px;
    background: var(--ops-surface-muted);
    color: #2563eb;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    padding: 0;
    text-decoration: none;
    display: grid;
    place-items: center;
    transition: all 0.16s ease;
  }

  .link-btn:hover {
    border-color: #93c5fd;
    background: #dbeafe;
    color: #1e40af;
  }

  .status-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 999px;
    margin-right: 7px;
    background: #22c55e;
  }

  .empty-state {
    border: 1px dashed var(--ops-border);
    border-radius: 14px;
    padding: 18px;
    background: var(--ops-surface-muted);
  }

  .empty-state strong {
    font-size: 13px;
  }

  .empty-state p {
    margin: 4px 0 0;
    color: var(--ops-secondary);
    font-size: 12px;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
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

  @media (prefers-reduced-motion: reduce) {
    .panel {
      animation: none;
    }
  }

  @media (max-width: 1180px) {
    .summary-grid,
    .dashboard-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .monitoring-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 820px) {
    .summary-grid,
    .dashboard-grid,
    .monitoring-grid,
    .update-form {
      grid-template-columns: 1fr;
    }

    .dns-item {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .dns-item .kuma-status {
      grid-column: 2;
      justify-self: start;
      max-width: 100%;
      margin-top: 2px;
    }

    .panel.wide {
      grid-column: auto;
    }
  }
</style>
