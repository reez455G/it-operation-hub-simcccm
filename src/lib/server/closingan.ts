import { getDatabase } from '$lib/server/db';
import { getZabbixClosinganAverages, getZabbixHosts, type ZabbixClosinganPeriod } from '$lib/server/zabbix';

export type ClosinganPeriod = ZabbixClosinganPeriod;
export type ClosinganLocation = 'on-premise' | 'cloud' | 'unknown';
export type ClosinganStatus = 'NORMAL' | 'WASPADA' | 'CRITICAL' | '-';

export interface ClosinganMetricRow {
  periodType: ClosinganPeriod;
  periodStart: string;
  periodEnd: string;
  hostId: string;
  serverName: string;
  center: string;
  location: ClosinganLocation;
  totalCore: number | null;
  ramBytes: number | null;
  cpuAverage: number | null;
  ramAverage: number | null;
  cpuStatus: ClosinganStatus;
  ramStatus: ClosinganStatus;
  collectedAt: string;
}

export interface ClosinganSnapshotResult {
  period: ClosinganPeriod;
  rows: ClosinganMetricRow[];
  lastRefreshedAt: string | null;
}

export interface RefreshClosinganResult extends ClosinganSnapshotResult {
  connected: boolean;
  error?: string;
}

function getHostLocation(interfaces: string[]): ClosinganLocation {
  if (interfaces.some((item) => item.startsWith('172.16.'))) return 'on-premise';
  if (interfaces.some((item) => item.startsWith('192.168.'))) return 'cloud';
  return 'unknown';
}

function center(tags: string[]): string {
  return tags.join(', ') || '-';
}

function metricStatus(value: number | null): ClosinganStatus {
  if (value === null) return '-';
  if (value <= 66) return 'NORMAL';
  if (value <= 85) return 'WASPADA';
  return 'CRITICAL';
}

function getPeriodRange(period: ClosinganPeriod): { start: string; end: string } {
  const now = new Date();
  if (period === 'previousMonth') {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0).toISOString(),
      end: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString()
    };
  }

  return {
    start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    end: now.toISOString()
  };
}

function normalizePeriod(value: string | null | undefined): ClosinganPeriod {
  return value === 'previousMonth' ? 'previousMonth' : 'last7';
}

function mapRow(row: Record<string, unknown>): ClosinganMetricRow {
  return {
    periodType: row.period_type as ClosinganPeriod,
    periodStart: String(row.period_start),
    periodEnd: String(row.period_end),
    hostId: String(row.host_id),
    serverName: String(row.server_name),
    center: String(row.center),
    location: row.location as ClosinganLocation,
    totalCore: row.total_core === null ? null : Number(row.total_core),
    ramBytes: row.ram_bytes === null ? null : Number(row.ram_bytes),
    cpuAverage: row.cpu_average === null ? null : Number(row.cpu_average),
    ramAverage: row.ram_average === null ? null : Number(row.ram_average),
    cpuStatus: row.cpu_status as ClosinganStatus,
    ramStatus: row.ram_status as ClosinganStatus,
    collectedAt: String(row.collected_at)
  };
}

export function getClosinganSnapshot(periodInput: string | null | undefined): ClosinganSnapshotResult {
  const period = normalizePeriod(periodInput);
  const db = getDatabase();
  const rows = db.prepare(`
    SELECT * FROM closingan_metrics
    WHERE period_type = ?
    ORDER BY server_name COLLATE NOCASE ASC
  `).all(period) as Record<string, unknown>[];

  const last = db.prepare(`
    SELECT MAX(collected_at) AS collected_at FROM closingan_metrics
    WHERE period_type = ?
  `).get(period) as { collected_at: string | null };

  return {
    period,
    rows: rows.map(mapRow),
    lastRefreshedAt: last.collected_at
  };
}

async function refreshAllClosinganSnapshots(): Promise<void> {
  for (const period of ['last7', 'previousMonth'] satisfies ClosinganPeriod[]) {
    const result = await refreshClosinganSnapshot(period);
    if (!result.connected) {
      console.error(`Closingan scheduled snapshot failed for ${period}`, result.error);
    }
  }
}

function millisecondsUntilNextClosinganRun(): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(0, 1, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime() - now.getTime();
}

export function startClosinganSnapshotScheduler(): void {
  const globalState = globalThis as typeof globalThis & { __closinganSnapshotSchedulerStarted?: boolean };
  if (globalState.__closinganSnapshotSchedulerStarted) return;
  globalState.__closinganSnapshotSchedulerStarted = true;

  const scheduleNextRun = () => {
    const delay = millisecondsUntilNextClosinganRun();
    console.log(`Closingan snapshot scheduler next run in ${Math.round(delay / 1000 / 60)} minutes`);

    setTimeout(() => {
      void refreshAllClosinganSnapshots()
        .catch((error) => console.error('Closingan scheduled snapshot failed', error))
        .finally(scheduleNextRun);
    }, delay);
  };

  scheduleNextRun();
}

export async function refreshClosinganSnapshot(periodInput: string | null | undefined): Promise<RefreshClosinganResult> {
  const period = normalizePeriod(periodInput);

  try {
    const [hostsResult, averagesResult] = await Promise.all([
      getZabbixHosts(),
      getZabbixClosinganAverages(period)
    ]);

    if (!hostsResult.connected || !averagesResult.connected) {
      throw new Error(hostsResult.error ?? averagesResult.error ?? 'Failed to fetch Zabbix closingan data');
    }

    const db = getDatabase();
    const { start, end } = getPeriodRange(period);
    const collectedAt = new Date().toISOString();
    const rows = hostsResult.hosts.map((host) => {
      const average = averagesResult.averages[host.hostId];
      const cpuAverage = average?.cpuUtilization ?? host.cpuUtilization;
      const ramAverage = average?.memoryUtilization ?? host.memoryUtilization;
      return {
        periodType: period,
        periodStart: start,
        periodEnd: end,
        hostId: host.hostId,
        serverName: host.name,
        center: center(host.tags),
        location: getHostLocation(host.interfaces),
        totalCore: average?.cpuCount ?? host.cpuCount,
        ramBytes: average?.memoryTotalBytes ?? host.memoryTotalBytes,
        cpuAverage,
        ramAverage,
        cpuStatus: metricStatus(cpuAverage),
        ramStatus: metricStatus(ramAverage),
        collectedAt
      } satisfies ClosinganMetricRow;
    });

    const replaceRows = db.transaction(() => {
      db.prepare('DELETE FROM closingan_metrics WHERE period_type = ?').run(period);
      const insert = db.prepare(`
        INSERT INTO closingan_metrics (
          period_type, period_start, period_end, host_id, server_name, center, location,
          total_core, ram_bytes, cpu_average, ram_average, cpu_status, ram_status, collected_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const row of rows) {
        insert.run(
          row.periodType,
          row.periodStart,
          row.periodEnd,
          row.hostId,
          row.serverName,
          row.center,
          row.location,
          row.totalCore,
          row.ramBytes,
          row.cpuAverage,
          row.ramAverage,
          row.cpuStatus,
          row.ramStatus,
          row.collectedAt
        );
      }
    });

    replaceRows();

    return {
      connected: true,
      period,
      rows,
      lastRefreshedAt: collectedAt
    };
  } catch (error) {
    const snapshot = getClosinganSnapshot(period);
    return {
      connected: false,
      ...snapshot,
      error: error instanceof Error ? error.message : 'Failed to refresh closingan snapshot'
    };
  }
}
