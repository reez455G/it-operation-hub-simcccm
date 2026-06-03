import { getOpenIncidentsStatus } from '$lib/server/goticket';
import { getUptimeKumaDnsMonitors } from '$lib/server/uptime-kuma';
import { getZabbixProblems } from '$lib/server/zabbix';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const [goticket, zabbix, uptimeKuma] = await Promise.all([
    getOpenIncidentsStatus(50),
    getZabbixProblems(100),
    getUptimeKumaDnsMonitors()
  ]);

  const alerts = [
    ...goticket.incidents.map((incident) => ({
      source: 'GoTicket' as const,
      severity: incident.priority,
      status: incident.status,
      title: incident.title,
      target: incident.ticketNumber,
      detail: `${incident.organization} · ${incident.center} · ${incident.creator}`,
      createdAt: incident.createdAt
    })),
    ...zabbix.problems.map((problem) => ({
      source: 'Zabbix' as const,
      severity: problem.severityLabel.toLowerCase(),
      status: 'open',
      title: problem.name,
      target: problem.hosts.join(', ') || 'Unknown host',
      detail: `Severity ${problem.severity} · Event ${problem.eventId}`,
      createdAt: problem.clock
    })),
    ...uptimeKuma.monitors
      .filter((monitor) => monitor.status === 'down' || monitor.status === 'pending' || monitor.status === 'unknown')
      .map((monitor) => ({
        source: 'Uptime Kuma' as const,
        severity: monitor.status === 'down' ? 'high' : 'warning',
        status: monitor.status,
        title: monitor.name,
        target: monitor.hostname,
        detail: monitor.responseTime ? `${monitor.responseTime}ms · Monitor ${monitor.monitorId}` : `Monitor ${monitor.monitorId}`,
        createdAt: new Date().toISOString()
      }))
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    connected: {
      goticket: goticket.connected,
      zabbix: zabbix.connected,
      uptimeKuma: uptimeKuma.connected
    },
    alerts
  };
};
