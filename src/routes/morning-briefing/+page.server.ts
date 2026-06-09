import { getOpenIncidents } from '$lib/server/goticket';
import { getTopActiveDnsRecords } from '$lib/server/dns-records';
import {
  getUptimeKumaDnsMonitors,
  getUptimeKumaMonitorAlerts,
  type UptimeKumaDnsMonitor,
  type UptimeKumaMonitorAlert
} from '$lib/server/uptime-kuma';
import {
  getZabbixHosts,
  getZabbixNetworkMetrics,
  getZabbixSummary,
  getZabbixVpnCenters,
  getZabbixVpnInterfaces,
  type ZabbixHost,
  type ZabbixVpnCenter,
  type ZabbixVpnInterface
} from '$lib/server/zabbix';
import type { PageServerLoad } from './$types';

type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

type BriefingSection = {
  title: string;
  items: string[];
};

type Correlation = {
  name: string;
  severity: Severity;
  affectedSystem: string;
  symptoms: string[];
  evidence: string[];
  possibleRootCause: string;
  businessImpact: string;
  recommendedAction: string;
  confidence: 'Low' | 'Medium' | 'High';
};

type PredictiveBlock = {
  horizon: '7 Days' | '14 Days' | '30 Days';
  items: string[];
};

type AnalysisCluster = {
  title: string;
  bullets: string[];
};

type Briefing = {
  generatedAt: string;
  score: number;
  scoreLabel: string;
  scoreReason: string[];
  executiveSummary: { severity: Severity | 'Healthy'; text: string }[];
  dataStatus: { source: string; connected: boolean; note: string }[];
  incidentCorrelations: Correlation[];
  networkAnalysis: {
    assessment: string;
    topInterfaces: Array<{ name: string; host: string; traffic: string }>;
    vpnProblems: string[];
    busiestNotes: string[];
  };
  serverAnalysis: {
    anomalies: string[];
    hotspots: string[];
    clusters: AnalysisCluster[];
  };
  databaseAnalysis: {
    notes: string[];
    risks: string[];
  };
  applicationAnalysis: {
    notes: string[];
    sslAlerts: string[];
    dnsAlerts: string[];
    latencyAlerts: string[];
  };
  securityAnalysis: {
    notes: string[];
    riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  };
  predictiveAnalysis: PredictiveBlock[];
  actionPlan: {
    immediate: string[];
    week: string[];
    preventive: string[];
  };
  finalConclusion: {
    immediate: string[];
    monitor: string[];
    normal: string[];
  };
};

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function formatBps(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} Gbps`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} Mbps`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)} Kbps`;
  return `${Math.round(value)} bps`;
}

function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value) ? 'n/a' : `${value.toFixed(1)}%`;
}

function hostLabel(host: ZabbixHost): string {
  return host.name || host.host || host.hostId;
}

function classifyHost(host: ZabbixHost): 'database' | 'container' | 'vm' | 'windows' | 'linux' | 'network' | 'application' | 'unknown' {
  const text = `${host.host} ${host.name} ${host.tags.join(' ')}`.toLowerCase();
  if (/(mysql|mariadb|postgres|postgresql|mssql|sql|oracle|database|db)/.test(text)) return 'database';
  if (/(docker|container|pod|kubernetes|k8s|containerd)/.test(text)) return 'container';
  if (/(vmware|virtual|hyper-v|kvm|vm\b|virtual machine)/.test(text)) return 'vm';
  if (/(windows|winserver|win srv|microsoft)/.test(text)) return 'windows';
  if (/(linux|ubuntu|centos|debian|rhel|redhat|almalinux)/.test(text)) return 'linux';
  if (/(router|switch|mikrotik|firewall|wan|isp|uplink|interface|core)/.test(text)) return 'network';
  if (/(web|app|api|portal|service|application)/.test(text)) return 'application';
  return 'unknown';
}

function severityFromHost(host: ZabbixHost): Severity | 'Low' | null {
  const cpu = host.cpuUtilization ?? 0;
  const memory = host.memoryUtilization ?? 0;
  const disk = host.diskSystemUtilization ?? 0;

  if (cpu > 95 || memory > 95 || disk > 95) return 'Critical';
  if (cpu > 85 || memory > 90 || disk > 90) return 'High';
  if (cpu > 70 || memory > 80 || disk > 80) return 'Medium';
  return null;
}

function severityFromPing(alert: UptimeKumaMonitorAlert): Severity | 'Low' {
  if (alert.reason === 'rto') return 'Critical';
  if (alert.reason === 'ssl-expiring') return 'High';
  if ((alert.responseTime ?? 0) >= 250) return 'High';
  return 'Medium';
}

function summarizeHostIssue(host: ZabbixHost): string {
  const parts: string[] = [];
  if (host.cpuUtilization !== null && host.cpuUtilization !== undefined) parts.push(`CPU ${formatPercent(host.cpuUtilization)}`);
  if (host.memoryUtilization !== null && host.memoryUtilization !== undefined) parts.push(`RAM ${formatPercent(host.memoryUtilization)}`);
  if (host.diskSystemUtilization !== null && host.diskSystemUtilization !== undefined) parts.push(`Disk ${formatPercent(host.diskSystemUtilization)}`);
  return parts.join(' · ');
}

function makeIssueText(host: ZabbixHost, category: string): string {
  const issue = summarizeHostIssue(host);
  return `${hostLabel(host)} (${category}) — ${issue || 'no direct metric captured'}`;
}

function countSeverity(items: Array<{ severity: Severity | 'Medium' | 'Low' }>): Record<string, number> {
  return items.reduce((acc, item) => {
    acc[item.severity] = (acc[item.severity] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);
}

function buildNetworkAnalysis(
  hosts: ZabbixHost[],
  networkMetrics: Awaited<ReturnType<typeof getZabbixNetworkMetrics>>,
  vpnCenters: Awaited<ReturnType<typeof getZabbixVpnCenters>>,
  vpnInterfaces: Awaited<ReturnType<typeof getZabbixVpnInterfaces>>
) {
  const hostMap = new Map(hosts.map((host) => [host.hostId, host]));

  const busiestInterfaces = Object.values(networkMetrics.metrics)
    .map((metric) => {
      const host = hostMap.get(metric.hostId);
      const traffic = metric.avg15mBps ?? metric.max1hBps ?? null;
      return {
        name: hostLabel(host ?? { hostId: metric.hostId, host: metric.hostId, name: metric.hostId, enabled: true, availability: 'unknown', cpuUtilization: null, memoryUtilization: null, cpuCount: null, memoryTotalBytes: null, diskSystemUtilization: null, networkAvg15mBps: null, networkMax1hBps: null, tags: [], interfaces: [] }),
        host: host?.host ?? metric.hostId,
        traffic: traffic ?? 0
      };
    })
    .filter((row) => row.traffic > 0)
    .sort((a, b) => b.traffic - a.traffic)
    .slice(0, 10)
    .map((row) => ({ name: row.name, host: row.host, traffic: formatBps(row.traffic) }));

  const vpnProblems = [
    ...vpnCenters.centers
      .filter((center) => center.status !== 'online')
      .map((center) => `${center.label}: ${center.status}${center.lastItemName ? ` (${center.lastItemName})` : ''}`),
    ...vpnInterfaces.centers
      .filter((center) => center.vpnInterfaces.some((iface) => iface.status !== 'active'))
      .map((center) => {
        const inactive = center.vpnInterfaces.filter((iface) => iface.status !== 'active').length;
        return `${center.label}: ${inactive} inactive VPN interface(s)`;
      })
  ];

  return {
    assessment: vpnProblems.length
      ? 'WAN/VPN menunjukkan tanda ketidakstabilan; ada center yang offline atau interface VPN yang tidak aktif.'
      : 'WAN/VPN terlihat stabil pada jendela observasi saat ini.',
    topInterfaces: busiestInterfaces,
    vpnProblems,
    busiestNotes: busiestInterfaces.length
      ? [
          'Top traffic didominasi interface dengan throughput tertinggi pada pengamatan saat ini.',
          'Tidak ada pengukuran kapasitas link fisik di feed ini, jadi utilisasi dihitung sebagai traffic relatif.'
        ]
      : ['Tidak ada traffic interface yang terbaca pada feed Zabbix saat ini.']
  };
}

function buildServerAnalysis(hosts: ZabbixHost[]) {
  const anomalies = hosts
    .map((host) => ({ host, severity: severityFromHost(host), category: classifyHost(host) }))
    .filter((entry) => entry.severity !== null)
    .sort((a, b) => {
      const rank: Record<Exclude<Severity, 'Low'>, number> = { Critical: 0, High: 1, Medium: 2 };
      return rank[a.severity as Exclude<Severity, 'Low'>] - rank[b.severity as Exclude<Severity, 'Low'>];
    }) as Array<{ host: ZabbixHost; severity: Exclude<Severity, 'Low'>; category: 'unknown' | 'database' | 'container' | 'vm' | 'windows' | 'linux' | 'network' | 'application' }>;


  const hotspots = anomalies.slice(0, 8).map((entry) => makeIssueText(entry.host, entry.category));

  const byCategory = ['linux', 'windows', 'database', 'container', 'vm', 'application', 'network'] as const;
  const clusters = byCategory.map((category) => {
    const entries = anomalies.filter((entry) => entry.category === category).slice(0, 5);
    return {
      title: category.charAt(0).toUpperCase() + category.slice(1),
      bullets: entries.length
        ? entries.map((entry) => `${hostLabel(entry.host)} — ${summarizeHostIssue(entry.host)}`)
        : ['No critical anomalies detected in the current snapshot.']
    };
  });

  return {
    anomalies: hotspots.length ? hotspots : ['No server resource anomaly exceeded warning thresholds in the current snapshot.'],
    hotspots,
    clusters
  };
}

function buildDatabaseAnalysis(hosts: ZabbixHost[], incidents: Awaited<ReturnType<typeof getOpenIncidents>>) {
  const dbHosts = hosts.filter((host) => classifyHost(host) === 'database');
  const pressure = dbHosts.filter((host) => severityFromHost(host) !== null);
  const incidentRefs = incidents.filter((incident) => /db|database|sql|postgres|mysql/i.test(`${incident.title} ${incident.description} ${incident.appName}`));

  return {
    notes: [
      dbHosts.length
        ? `${dbHosts.length} database-related host(s) identified from host naming/tags.`
        : 'No dedicated database host was identified from the current Zabbix inventory feed.',
      incidentRefs.length
        ? `${incidentRefs.length} open ticket(s) mention database-related keywords.`
        : 'No open GoTicket incident explicitly references a database service.'
    ],
    risks: pressure.length
      ? pressure.slice(0, 5).map((host) => `${hostLabel(host)} — ${summarizeHostIssue(host)}`)
      : ['No database resource bottleneck observed from available telemetry.']
  };
}

function buildApplicationAnalysis(alerts: UptimeKumaMonitorAlert[]) {
  const sslAlerts = alerts.filter((alert) => alert.reason === 'ssl-expiring');
  const dnsAlerts = alerts.filter((alert) => alert.reason === 'rto' || alert.type === 'dns');
  const latencyAlerts = alerts.filter((alert) => alert.reason === 'high-ping');

  return {
    notes: [
      alerts.length
        ? `${alerts.length} Uptime Kuma alert(s) were raised across availability, latency, and SSL checks.`
        : 'No application availability alert was raised in the last refresh window.'
    ],
    sslAlerts: sslAlerts.length
      ? sslAlerts.slice(0, 5).map((alert) => `${alert.hostname} — SSL expires in ${alert.certDaysRemaining} day(s)`)
      : ['No SSL certificate is currently inside the H-7 window.'],
    dnsAlerts: dnsAlerts.length
      ? dnsAlerts.slice(0, 5).map((alert) => `${alert.hostname} — ${alert.message}`)
      : ['No DNS availability alert is active in the current snapshot.'],
    latencyAlerts: latencyAlerts.length
      ? latencyAlerts.slice(0, 5).map((alert) => `${alert.hostname} — ${alert.responseTime ?? 0}ms response time`)
      : ['No significant latency spike detected in the current snapshot.']
  };
}

function buildSecurityAnalysis(alerts: UptimeKumaMonitorAlert[], incidents: Awaited<ReturnType<typeof getOpenIncidents>>) {
  const sslIssues = alerts.filter((alert) => alert.reason === 'ssl-expiring').length;
  const authIncidents = incidents.filter((incident) => /login|auth|credential|password|vpn/i.test(`${incident.title} ${incident.description}`)).length;
  const riskLevel: 'Low' | 'Medium' | 'High' | 'Critical' = sslIssues > 0 || authIncidents > 0 ? (sslIssues > 2 ? 'High' : 'Medium') : 'Low';

  return {
    notes: [
      sslIssues
        ? `${sslIssues} SSL certificate(s) are inside the renewal window (≤ 7 days).`
        : 'No certificate renewal risk detected in the current monitored set.',
      authIncidents
        ? `${authIncidents} open incident(s) contain authentication-related keywords.`
        : 'No direct brute-force or failed-login telemetry is exposed in the current feeds.'
    ],
    riskLevel
  };
}

function buildPredictiveAnalysis(
  briefing: {
    sslAlerts: string[];
    criticalHosts: ZabbixHost[];
    highHosts: ZabbixHost[];
    vpnProblems: string[];
    busyInterfaces: Array<{ host: string; traffic: string }>;
  }
): PredictiveBlock[] {
  return [
    {
      horizon: '7 Days',
      items: [
        briefing.sslAlerts[0] ?? 'No certificate expires within 7 days from the current snapshot.',
        briefing.criticalHosts.length
          ? `${briefing.criticalHosts.length} host(s) are already in critical resource state and may worsen without intervention.`
          : 'No server is currently in a critical CPU/RAM/Disk state.'
      ]
    },
    {
      horizon: '14 Days',
      items: [
        briefing.highHosts.length
          ? `${briefing.highHosts.length} host(s) are in high-pressure state and should be watched for trend escalation.`
          : 'No server is currently in a high-pressure resource state.',
        briefing.vpnProblems.length
          ? 'VPN instability may continue if the upstream WAN/edge issue is not corrected.'
          : 'VPN connectivity is currently stable enough that no immediate 14-day regression is predicted.'
      ]
    },
    {
      horizon: '30 Days',
      items: [
        briefing.busyInterfaces.length
          ? 'The busiest interfaces may approach saturation during business peaks if traffic growth continues.'
          : 'No interface traffic trend is high enough to project saturation in the next 30 days.',
        'Resource hotspots on servers should be re-reviewed monthly to prevent surprise outages.'
      ]
    }
  ];
}

export const load: PageServerLoad = async () => {
  const [summary, hosts, networkMetrics, vpnCenters, vpnInterfaces, incidents, dnsMonitors, dnsAlerts] = await Promise.all([
    getZabbixSummary(),
    getZabbixHosts(),
    getZabbixNetworkMetrics(),
    getZabbixVpnCenters(),
    getZabbixVpnInterfaces(),
    getOpenIncidents(10),
    getUptimeKumaDnsMonitors(),
    getUptimeKumaMonitorAlerts()
  ]);

  const topDnsRecords = getTopActiveDnsRecords(5);
  const hostMap = new Map(hosts.hosts.map((host) => [host.hostId, host]));
  const criticalHosts = hosts.hosts.filter((host) => severityFromHost(host) === 'Critical');
  const highHosts = hosts.hosts.filter((host) => severityFromHost(host) === 'High');
  const mediumHosts = hosts.hosts.filter((host) => severityFromHost(host) === 'Medium');

  const topInterfaces = Object.values(networkMetrics.metrics)
    .map((metric) => {
      const host = hostMap.get(metric.hostId);
      const traffic = metric.avg15mBps ?? metric.max1hBps ?? 0;
      return {
        host: host?.host ?? metric.hostId,
        name: hostLabel(host ?? {
          hostId: metric.hostId,
          host: metric.hostId,
          name: metric.hostId,
          enabled: true,
          availability: 'unknown',
          cpuUtilization: null,
          memoryUtilization: null,
          cpuCount: null,
          memoryTotalBytes: null,
          diskSystemUtilization: null,
          networkAvg15mBps: null,
          networkMax1hBps: null,
          tags: [],
          interfaces: []
        }),
        traffic
      };
    })
    .filter((row) => row.traffic > 0)
    .sort((a, b) => b.traffic - a.traffic)
    .slice(0, 10)
    .map((row) => ({ host: row.host, name: row.name, traffic: formatBps(row.traffic) }));

  const networkAnalysis = buildNetworkAnalysis(hosts.hosts, networkMetrics, vpnCenters, vpnInterfaces);
  const serverAnalysis = buildServerAnalysis(hosts.hosts);
  const databaseAnalysis = buildDatabaseAnalysis(hosts.hosts, incidents);
  const applicationAnalysis = buildApplicationAnalysis(dnsAlerts.alerts);
  const securityAnalysis = buildSecurityAnalysis(dnsAlerts.alerts, incidents);

  const busyInterfaces = topInterfaces.map((item) => ({ host: item.host, traffic: item.traffic }));
  const predictiveAnalysis = buildPredictiveAnalysis({
    sslAlerts: applicationAnalysis.sslAlerts,
    criticalHosts,
    highHosts,
    vpnProblems: networkAnalysis.vpnProblems,
    busyInterfaces
  });

  const criticalCount = criticalHosts.length + networkAnalysis.vpnProblems.filter((entry) => /offline|down/i.test(entry)).length + dnsAlerts.alerts.filter((alert) => alert.reason === 'rto').length;
  const highCount = highHosts.length + dnsAlerts.alerts.filter((alert) => alert.reason === 'ssl-expiring' || alert.reason === 'high-ping').length;
  const mediumCount = mediumHosts.length + incidents.filter((incident) => incident.priority === 'medium').length;
  const score = clampScore(100 - (criticalCount * 12) - (highCount * 6) - (mediumCount * 3));
  const scoreLabel = score >= 90 ? 'Excellent' : score >= 80 ? 'Good' : score >= 70 ? 'Fair' : 'Critical';

  const executiveSummary = [
    criticalCount > 0
      ? { severity: 'Critical' as const, text: `🔴 ${criticalCount} critical issue cluster(s) detected across DNS, VPN, and server resources.` }
      : { severity: 'Healthy' as const, text: '🟢 No critical outage cluster detected in the current telemetry snapshot.' },
    applicationAnalysis.sslAlerts.length > 0
      ? { severity: 'High' as const, text: `🟠 ${applicationAnalysis.sslAlerts.length} SSL certificate(s) are inside the H-7 renewal window.` }
      : { severity: 'Healthy' as const, text: '🟢 No SSL certificate is currently inside the H-7 renewal window.' },
    dnsAlerts.alerts.some((alert) => alert.reason === 'rto')
      ? { severity: 'Critical' as const, text: `🔴 DNS/Uptime Kuma reports service-down events that require immediate validation.` }
      : { severity: 'Healthy' as const, text: '🟢 No hard DNS/service-down event detected in the latest alert batch.' },
    networkAnalysis.vpnProblems.length > 0
      ? { severity: 'High' as const, text: `🟠 VPN stability needs review: ${networkAnalysis.vpnProblems.slice(0, 2).join('; ')}.` }
      : { severity: 'Healthy' as const, text: '🟢 VPN connectivity is stable in the current snapshot.' },
    topInterfaces.length > 0
      ? { severity: 'Medium' as const, text: `🟡 Top traffic interfaces are active and should be tracked for peak-hour saturation.` }
      : { severity: 'Healthy' as const, text: '🟢 No elevated interface traffic trend detected.' },
    criticalCount === 0 && highCount === 0 && mediumCount === 0
      ? { severity: 'Healthy' as const, text: '🟢 No major resource anomaly surfaced from Zabbix host metrics.' }
      : { severity: 'Medium' as const, text: '🟡 Some hosts show pressure but are not yet in outage territory.' }
  ];

  const incidentCorrelations: Correlation[] = [];

  if (applicationAnalysis.sslAlerts.length > 0) {
    incidentCorrelations.push({
      name: 'SSL Certificate Renewal Window',
      severity: 'High',
      affectedSystem: 'Public web applications and HTTPS endpoints',
      symptoms: ['Certificates close to expiration (≤ 7 days)', 'Potential browser warnings if renewal is delayed'],
      evidence: applicationAnalysis.sslAlerts.slice(0, 3),
      possibleRootCause: 'Certificate lifecycle is not being renewed ahead of the operational threshold.',
      businessImpact: 'Users may see security warnings or lose access to customer-facing web applications.',
      recommendedAction: 'Renew and redeploy affected certificates today; confirm the new expiry dates in Uptime Kuma.',
      confidence: 'High'
    });
  }

  if (dnsAlerts.alerts.some((alert) => alert.reason === 'rto' || alert.reason === 'high-ping')) {
    incidentCorrelations.push({
      name: 'DNS / Availability Degradation',
      severity: dnsAlerts.alerts.some((alert) => alert.reason === 'rto') ? 'Critical' : 'High',
      affectedSystem: 'DNS services and monitored web endpoints',
      symptoms: dnsAlerts.alerts.slice(0, 3).map((alert) => alert.message),
      evidence: dnsAlerts.alerts.slice(0, 3).map((alert) => `${alert.hostname} · ${alert.reason} · ${alert.clock}`),
      possibleRootCause: 'Service-side instability or upstream connectivity issue affecting DNS/HTTP probe success.',
      businessImpact: 'Users may experience intermittent resolution failure, timeouts, or slow application access.',
      recommendedAction: 'Check the affected host, upstream link, and monitor configuration; validate whether the outage is real or a probe issue.',
      confidence: 'High'
    });
  }

  if (networkAnalysis.vpnProblems.length > 0) {
    incidentCorrelations.push({
      name: 'VPN / WAN Instability',
      severity: 'High',
      affectedSystem: 'Branch VPN services and WAN edges',
      symptoms: networkAnalysis.vpnProblems.slice(0, 3),
      evidence: networkAnalysis.vpnProblems.slice(0, 3),
      possibleRootCause: 'WAN instability, ISP degradation, or edge router/session problems.',
      businessImpact: 'Branch users may face reconnection loops, packet loss, and delayed access to internal systems.',
      recommendedAction: 'Validate WAN health, session stability, and edge router logs; escalate to ISP if flapping persists.',
      confidence: 'Medium'
    });
  }

  if (criticalHosts.length > 0 || highHosts.length > 0) {
    incidentCorrelations.push({
      name: 'Server Resource Pressure',
      severity: criticalHosts.length > 0 ? 'Critical' : 'High',
      affectedSystem: 'Linux/Windows servers, VMs, and container hosts',
      symptoms: [...criticalHosts, ...highHosts].slice(0, 3).map((host) => `${hostLabel(host)} — ${summarizeHostIssue(host)}`),
      evidence: [...criticalHosts, ...highHosts].slice(0, 3).map((host) => `${host.host} · ${classifyHost(host)}`),
      possibleRootCause: 'Sustained workload growth, insufficient capacity, or a runaway process/service on one or more hosts.',
      businessImpact: 'Application latency, service restarts, or outright outages can occur if resource pressure keeps increasing.',
      recommendedAction: 'Tune noisy workloads, clear disk pressure, and add capacity to the most stressed hosts.',
      confidence: 'High'
    });
  }

  const dataStatus = [
    { source: 'Zabbix', connected: summary.connected, note: summary.connected ? `${summary.problemCount} problem(s) currently open.` : summary.error ?? 'Unavailable' },
    { source: 'Uptime Kuma', connected: dnsAlerts.connected, note: dnsAlerts.connected ? `${dnsAlerts.alerts.length} alert(s) currently visible.` : dnsAlerts.error ?? 'Unavailable' },
    { source: 'GoTicket', connected: true, note: `${incidents.length} open incident(s) fetched.` },
    { source: 'DNS Records', connected: true, note: `${topDnsRecords.length} active records sampled.` }
  ];

  const briefing: Briefing = {
    generatedAt: new Date().toISOString(),
    score,
    scoreLabel,
    scoreReason: [
      criticalCount > 0 ? `${criticalCount} critical cluster(s) were detected.` : 'No critical cluster detected.',
      highCount > 0 ? `${highCount} high-severity signal(s) are active.` : 'No high-severity signal detected.',
      mediumCount > 0 ? `${mediumCount} medium-severity signal(s) need monitoring.` : 'No medium-severity pressure detected.'
    ],
    executiveSummary,
    dataStatus,
    incidentCorrelations,
    networkAnalysis: {
      ...networkAnalysis,
      topInterfaces,
      busiestNotes: networkAnalysis.busiestNotes
    },
    serverAnalysis,
    databaseAnalysis,
    applicationAnalysis,
    securityAnalysis,
    predictiveAnalysis,
    actionPlan: {
      immediate: [
        applicationAnalysis.sslAlerts[0] ? `Renew certificate: ${applicationAnalysis.sslAlerts[0]}` : 'Confirm all certificates outside the H-7 window.',
        dnsAlerts.alerts.some((alert) => alert.reason === 'rto') ? 'Validate the affected DNS/service-down probes and confirm real outage vs probe issue.' : 'No hard DNS outage, keep watch on the alert queue.',
        networkAnalysis.vpnProblems.length > 0 ? 'Investigate the unstable VPN centers and verify WAN/router logs.' : 'No immediate VPN outage; continue monitoring branch sessions.'
      ],
      week: [
        criticalHosts.length ? `Resolve ${criticalHosts.length} critical server resource issue(s).` : 'No critical server resource issue to schedule this week.',
        highHosts.length ? `Track ${highHosts.length} high-pressure host(s) and verify capacity planning.` : 'No high-pressure host growth trend to schedule this week.',
        topInterfaces.length ? 'Review top traffic interfaces and compare against link capacity/headroom.' : 'No interface traffic trend requires weekly review.'
      ],
      preventive: [
        'Standardize SSL renewal reminders at least 14 days before expiry.',
        'Add threshold alerts for the busiest WAN interfaces and server resource trends.',
        'Run a monthly review of VPN stability, DNS health, and incident recurrence.'
      ]
    },
    finalConclusion: {
      immediate: [
        applicationAnalysis.sslAlerts.length > 0 ? 'SSL renewal is the most immediate business risk.' : 'No certificate expiry risk is immediate.',
        dnsAlerts.alerts.some((alert) => alert.reason === 'rto') ? 'One or more services need immediate validation because a hard-down signal is present.' : 'No hard service-down signal is visible right now.'
      ],
      monitor: [
        criticalHosts.length + highHosts.length > 0 ? 'Server resource pressure must be watched closely.' : 'Server resource pressure is currently within acceptable bounds.',
        networkAnalysis.vpnProblems.length > 0 ? 'VPN/WAN stability should remain under close watch.' : 'VPN/WAN appears stable at the moment.'
      ],
      normal: [
        'No direct database outage is identified from the current feed.',
        'Several monitored systems remain healthy and available in the latest snapshot.'
      ]
    }
  };

  return {
    briefing,
    summary,
    dnsRecords: topDnsRecords,
    incidents,
    hosts: hosts.hosts,
    vpnCenters: vpnCenters.centers,
    vpnInterfaces: vpnInterfaces.centers,
    dnsMonitors: dnsMonitors.monitors,
    dnsAlerts: dnsAlerts.alerts
  };
};
