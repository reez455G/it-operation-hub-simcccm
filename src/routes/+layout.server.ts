import { findUserBySessionToken } from '$lib/server/users';
import { getZabbixSummary } from '$lib/server/zabbix';
import { getUptimeKumaMonitorAlerts } from '$lib/server/uptime-kuma';
import type { LayoutServerLoad } from './$types';

const opsShellPaths = new Set(['/', '/morning-briefing', '/monitoring', '/vpn-connection', '/closingan', '/alerts', '/zabbix', '/dns-records']);

export const load: LayoutServerLoad = async ({ cookies, url }) => {
  if (!opsShellPaths.has(url.pathname)) {
    return { opsShell: null };
  }

  const sessionToken = cookies.get('auth');
  const [user, zabbix, uptimeKumaAlerts] = await Promise.all([
    sessionToken ? findUserBySessionToken(sessionToken) : Promise.resolve(undefined),
    getZabbixSummary().catch(() => ({ problemCount: 0, problems: [], connected: false })),
    getUptimeKumaMonitorAlerts().catch(() => ({ connected: false, alerts: [] }))
  ]);

  const dnsAlertProblems = uptimeKumaAlerts.alerts.map((alert) => ({
    eventId: `uptime-kuma-${alert.monitorId}`,
    name: alert.message,
    severity: alert.severity === 'high' ? 4 : 2,
    severityLabel: alert.reason === 'rto' ? 'High' : 'Warning',
    clock: alert.clock,
    hosts: [`${alert.type}${alert.port ? `:${alert.port}` : ''}`]
  }));

  return {
    opsShell: {
      alertCount: ('problemCount' in zabbix ? zabbix.problemCount : 0) + uptimeKumaAlerts.alerts.length,
      alertConnected: ('connected' in zabbix ? zabbix.connected : false) || uptimeKumaAlerts.connected,
      alertProblems: [...dnsAlertProblems, ...('problems' in zabbix ? zabbix.problems : [])].slice(0, 3),
      dnsAlerts: uptimeKumaAlerts.alerts,
      user: user
        ? {
            email: user.email,
            displayName: user.displayName ?? '',
            avatarUrl: user.avatarUrl ?? '',
            about: user.about ?? ''
          }
        : null
    }
  };
};
