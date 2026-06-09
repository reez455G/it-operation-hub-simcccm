import { io, type Socket } from 'socket.io-client';
import { numberEnv, requireEnv } from './env';

export interface UptimeKumaMonitorStatus {
  monitorId: string;
  name: string;
  type: string;
  status: 'up' | 'down' | 'pending' | 'unknown';
  responseTime?: number;
  certDaysRemaining?: number;
}

export interface UptimeKumaStatusResult {
  connected: boolean;
  statuses: Record<string, UptimeKumaMonitorStatus>;
}

export interface UptimeKumaDnsMonitor {
  monitorId: string;
  name: string;
  hostname: string;
  type: string;
  port?: string;
  certDaysRemaining?: number;
  status: 'up' | 'down' | 'pending' | 'unknown';
  responseTime?: number;
}

export interface UptimeKumaDnsMonitorsResult {
  connected: boolean;
  monitors: UptimeKumaDnsMonitor[];
  error?: string;
}

export interface UptimeKumaMonitorAlert {
  monitorId: string;
  name: string;
  hostname: string;
  type: string;
  port?: string;
  certDaysRemaining?: number;
  status: UptimeKumaDnsMonitor['status'];
  responseTime?: number;
  reason: 'rto' | 'high-ping' | 'ssl-expiring';
  severity: 'warning' | 'high';
  message: string;
  clock: string;
}

export interface UptimeKumaPingSpike {
  time: string;
  ping: number;
}

export interface UptimeKumaMonitorHistoryResult {
  connected: boolean;
  monitorId: string;
  avgPing24h: number | null;
  maxPing24h: number | null;
  uptime24h: number | null;
  beatCount: number;
  spikeThresholdMs: number;
  spikeCount24h: number;
  lastSpike?: UptimeKumaPingSpike;
  lastDown?: { time: string };
  latestBeat?: { time: string; ping?: number | null; status: number };
  recentSpikes: UptimeKumaPingSpike[];
  error?: string;
}

interface RawMonitorMetric {
  monitorId: string;
  name: string;
  type: string;
  url?: string;
  hostname?: string;
  port?: string;
  status?: number;
  responseTime?: number;
  certDaysRemaining?: number;
}

interface UptimeKumaBeat {
  monitor_id: number;
  status: number;
  ping?: number | null;
  time: string;
}

const requestTimeoutMs = numberEnv('UPTIME_KUMA_TIMEOUT_MS', 5000);
let monitorAlertsCache: { expiresAt: number; data: { connected: boolean; alerts: UptimeKumaMonitorAlert[]; error?: string } } | undefined;
const monitorsCache = new Map<string, { expiresAt: number; data: UptimeKumaDnsMonitorsResult }>();
const historyCache = new Map<string, { expiresAt: number; data: UptimeKumaMonitorHistoryResult }>();
const pendingHistoryRequests = new Map<string, Promise<UptimeKumaMonitorHistoryResult>>();
const pingSpikeThresholdMs = numberEnv('UPTIME_KUMA_SPIKE_THRESHOLD_MS', 100);

export function resetUptimeKumaCaches(): void {
  monitorAlertsCache = undefined;
  monitorsCache.clear();
  historyCache.clear();
  pendingHistoryRequests.clear();
}

function parseLabels(labelText: string): Record<string, string> {
  const labels: Record<string, string> = {};
  const regex = /(\w+)="((?:\\"|[^"])*)"/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(labelText))) {
    labels[match[1]] = match[2].replace(/\\"/g, '"');
  }

  return labels;
}

function normalizeHost(value?: string): string | undefined {
  if (!value || value === 'null') return undefined;

  try {
    const url = value.startsWith('http://') || value.startsWith('https://') ? new URL(value) : undefined;
    return url ? url.hostname.toLowerCase() : value.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
  } catch {
    return value.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
  }
}

function statusFromValue(value?: number): UptimeKumaMonitorStatus['status'] {
  if (value === 1) return 'up';
  if (value === 0) return 'down';
  if (value === 2) return 'pending';
  return 'unknown';
}

function socketCall<T>(socket: Socket, event: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(requestTimeoutMs).emit(event, ...args, (error: Error | null, response: T) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

async function withUptimeKumaSocket<T>(callback: (socket: Socket) => Promise<T>): Promise<T> {
  const baseUrl = requireEnv('UPTIME_KUMA_BASE_URL');
  const username = requireEnv('UPTIME_KUMA_USER');
  const password = requireEnv('UPTIME_KUMA_PASSWORD');

  const socket = io(baseUrl, {
    transports: ['websocket'],
    reconnection: false,
    timeout: requestTimeoutMs
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Uptime Kuma socket connection timeout')), requestTimeoutMs);
      socket.once('connect', () => {
        clearTimeout(timeout);
        resolve();
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });

    const login = await socketCall<{ ok?: boolean; msg?: string }>(socket, 'login', { username, password, token: '' });
    if (login?.ok === false) {
      throw new Error(login.msg || 'Uptime Kuma login failed');
    }

    return await callback(socket);
  } finally {
    socket.close();
  }
}

async function fetchMetrics(): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  const baseUrl = requireEnv('UPTIME_KUMA_BASE_URL');
  const apiKey = requireEnv('UPTIME_KUMA_API_KEY');
  const auth = Buffer.from(`:${apiKey}`).toString('base64');

  try {
    const response = await fetch(`${baseUrl}/metrics`, {
      headers: {
        authorization: `Basic ${auth}`,
        accept: 'text/plain'
      },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Uptime Kuma metrics failed with status ${response.status}`);
    }

    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

function parseMetrics(metrics: string): RawMonitorMetric[] {
  const monitors = new Map<string, RawMonitorMetric>();

  for (const line of metrics.split('\n')) {
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^(monitor_status|monitor_response_time|monitor_cert_days_remaining)\{(.+)\}\s+(-?\d+(?:\.\d+)?)/);
    if (!match) continue;

    const [, metricName, labelText, rawValue] = match;
    const labels = parseLabels(labelText);
    const monitorId = labels.monitor_id;
    if (!monitorId) continue;

    const monitor = monitors.get(monitorId) ?? {
      monitorId,
      name: labels.monitor_name ?? monitorId,
      type: labels.monitor_type ?? 'unknown',
      url: labels.monitor_url,
      hostname: labels.monitor_hostname,
      port: labels.monitor_port
    };

    const value = Number(rawValue);
    if (metricName === 'monitor_status') monitor.status = value;
    if (metricName === 'monitor_response_time') monitor.responseTime = value;
    if (metricName === 'monitor_cert_days_remaining') monitor.certDaysRemaining = value;

    monitors.set(monitorId, monitor);
  }

  return [...monitors.values()];
}

function scoreMatch(domain: string, monitor: RawMonitorMetric): number {
  const host = normalizeHost(monitor.hostname);
  const urlHost = normalizeHost(monitor.url);
  const name = monitor.name.toLowerCase();
  const normalizedDomain = domain.toLowerCase();

  if (monitor.type === 'dns' && host === normalizedDomain) return 100;
  if (host === normalizedDomain) return 80;
  if (urlHost === normalizedDomain) return 70;
  if (name === normalizedDomain) return 60;
  if (name.includes(normalizedDomain)) return 40;
  return 0;
}

function mapBestMonitor(domain: string, monitors: RawMonitorMetric[]): UptimeKumaMonitorStatus | undefined {
  const best = monitors
    .map((monitor) => ({ monitor, score: scoreMatch(domain, monitor) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.monitor;

  if (!best) return undefined;

  return {
    monitorId: best.monitorId,
    name: best.name,
    type: best.type,
    status: statusFromValue(best.status),
    responseTime: best.responseTime,
    certDaysRemaining: best.certDaysRemaining
  };
}

export async function getUptimeKumaStatuses(domains: string[]): Promise<UptimeKumaStatusResult> {
  try {
    const metrics = await fetchMetrics();
    const monitors = parseMetrics(metrics);
    const statuses: Record<string, UptimeKumaMonitorStatus> = {};

    for (const domain of domains) {
      const status = mapBestMonitor(domain, monitors);
      if (status) statuses[domain] = status;
    }

    return { connected: true, statuses };
  } catch (error) {
    console.error('Uptime Kuma integration failed', error);
    return { connected: false, statuses: {} };
  }
}

export async function getUptimeKumaMonitorHistory(monitorId: string): Promise<UptimeKumaMonitorHistoryResult> {
  const cached = historyCache.get(monitorId);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const pending = pendingHistoryRequests.get(monitorId);
  if (pending) return pending;

  const request = (async () => {
    try {
      const data = await withUptimeKumaSocket(async (socket) => {
      const response = await socketCall<{ ok?: boolean; msg?: string; data?: UptimeKumaBeat[] }>(
        socket,
        'getMonitorBeats',
        Number(monitorId),
        24
      );

      if (response?.ok === false) {
        throw new Error(response.msg || 'Uptime Kuma heartbeat query failed');
      }

      const beats = response.data ?? [];
      const pingValues = beats
        .map((beat) => beat.ping)
        .filter((ping): ping is number => typeof ping === 'number' && Number.isFinite(ping) && ping >= 0);
      const spikes = beats
        .filter((beat) => typeof beat.ping === 'number' && beat.ping >= pingSpikeThresholdMs)
        .map((beat) => ({ time: beat.time, ping: beat.ping as number }))
        .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
      const upBeats = beats.filter((beat) => beat.status === 1).length;
      const sortedBeats = [...beats].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
      const latestBeat = sortedBeats[0];
      const lastDown = sortedBeats.find((beat) => beat.status === 0);

      return {
        connected: true,
        monitorId,
        avgPing24h: pingValues.length
          ? Number((pingValues.reduce((sum, ping) => sum + ping, 0) / pingValues.length).toFixed(1))
          : null,
        maxPing24h: pingValues.length ? Math.max(...pingValues) : null,
        uptime24h: beats.length ? Number(((upBeats / beats.length) * 100).toFixed(2)) : null,
        beatCount: beats.length,
        spikeThresholdMs: pingSpikeThresholdMs,
        spikeCount24h: spikes.length,
        lastSpike: spikes[0],
        lastDown: lastDown ? { time: lastDown.time } : undefined,
        latestBeat: latestBeat ? { time: latestBeat.time, ping: latestBeat.ping, status: latestBeat.status } : undefined,
        recentSpikes: spikes.slice(0, 5)
      } satisfies UptimeKumaMonitorHistoryResult;
    });

      historyCache.set(monitorId, { expiresAt: Date.now() + 5 * 60 * 1000, data });
      return data;
    } catch (error) {
      console.error('Uptime Kuma history failed', error);
      return {
        connected: false,
        monitorId,
        avgPing24h: null,
        maxPing24h: null,
        uptime24h: null,
        beatCount: 0,
        spikeThresholdMs: pingSpikeThresholdMs,
        spikeCount24h: 0,
        recentSpikes: [],
        error: error instanceof Error ? error.message : 'Uptime Kuma history failed'
      };
    } finally {
      pendingHistoryRequests.delete(monitorId);
    }
  })();

  pendingHistoryRequests.set(monitorId, request);
  return request;
}

export async function getUptimeKumaDnsMonitors(): Promise<UptimeKumaDnsMonitorsResult> {
  const cached = monitorsCache.get('all');
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const metrics = await fetchMetrics();
    const monitors = parseMetrics(metrics)
      .map((monitor) => ({
        monitorId: monitor.monitorId,
        name: monitor.name,
        hostname: normalizeHost(monitor.hostname) ?? normalizeHost(monitor.url) ?? monitor.name,
        type: monitor.type,
        port: monitor.port && monitor.port !== 'null' ? monitor.port : undefined,
        certDaysRemaining: monitor.certDaysRemaining,
        status: statusFromValue(monitor.status),
        responseTime: monitor.responseTime
      }))
      .filter((monitor) => monitor.hostname)
      .sort((a, b) => a.hostname.localeCompare(b.hostname));

    const data = { connected: true, monitors } satisfies UptimeKumaDnsMonitorsResult;
    monitorsCache.set('all', { expiresAt: Date.now() + 30 * 1000, data });
    return data;
  } catch (error) {
    console.error('Uptime Kuma integration failed', error);
    return { connected: false, monitors: [], error: error instanceof Error ? error.message : 'Uptime Kuma integration failed' };
  }
}

export async function getUptimeKumaMonitorAlerts(): Promise<{ connected: boolean; alerts: UptimeKumaMonitorAlert[]; error?: string }> {
  if (monitorAlertsCache && monitorAlertsCache.expiresAt > Date.now()) return monitorAlertsCache.data;

  const thresholdMs = Number(process.env.UPTIME_KUMA_ALERT_PING_THRESHOLD_MS ?? '100');
  const result = await getUptimeKumaDnsMonitors();
  const now = new Date().toISOString();

  const alertMonitors = result.monitors
    .filter((monitor) => {
      const sslExpiring = monitor.certDaysRemaining !== undefined && monitor.certDaysRemaining <= 7;
      const highPing = monitor.responseTime !== undefined && monitor.responseTime >= thresholdMs;
      return monitor.status === 'down' || highPing || sslExpiring;
    });

  const histories = new Map<string, UptimeKumaMonitorHistoryResult>();
  await Promise.all(alertMonitors.slice(0, 20).map(async (monitor) => {
    try {
      const history = await getUptimeKumaMonitorHistory(monitor.monitorId);
      histories.set(monitor.monitorId, history);
    } catch (error) {
      console.error(`Uptime Kuma alert history failed for monitor ${monitor.monitorId}`, error);
    }
  }));

  const alerts = alertMonitors
    .map((monitor) => {
      const isRto = monitor.status === 'down';
      const isSslExpiring = monitor.certDaysRemaining !== undefined && monitor.certDaysRemaining <= 7;
      const history = histories.get(monitor.monitorId);
      const clock = isRto
        ? history?.lastDown?.time ?? history?.latestBeat?.time ?? now
        : isSslExpiring
          ? history?.latestBeat?.time ?? now
          : history?.lastSpike?.time ?? history?.latestBeat?.time ?? now;

      return {
        monitorId: monitor.monitorId,
        name: monitor.name,
        hostname: monitor.hostname,
        type: monitor.type,
        port: monitor.port,
        certDaysRemaining: monitor.certDaysRemaining,
        status: monitor.status,
        responseTime: monitor.responseTime,
        reason: isRto ? 'rto' : isSslExpiring ? 'ssl-expiring' : 'high-ping',
        severity: isRto || isSslExpiring ? 'high' : 'warning',
        message: isRto
          ? `${monitor.hostname} RTO / down`
          : isSslExpiring
            ? `${monitor.hostname} SSL expires in ${monitor.certDaysRemaining} day(s)`
            : `${monitor.hostname} ping ${monitor.responseTime}ms ≥ ${thresholdMs}ms`,
        clock
      } satisfies UptimeKumaMonitorAlert;
    })
    .sort((a, b) => new Date(b.clock).getTime() - new Date(a.clock).getTime());

  const data = { connected: result.connected, alerts, error: result.error };
  monitorAlertsCache = { expiresAt: Date.now() + 60 * 1000, data };
  return data;
}
