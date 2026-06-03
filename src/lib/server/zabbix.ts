export interface ZabbixProblem {
  eventId: string;
  name: string;
  severity: number;
  severityLabel: string;
  clock: string;
  hosts: string[];
}

export interface ZabbixSummary {
  connected: boolean;
  hostCount: number;
  availableHostCount: number;
  problemCount: number;
  highProblemCount: number;
  problems: ZabbixProblem[];
  error?: string;
}

export interface ZabbixHost {
  hostId: string;
  host: string;
  name: string;
  enabled: boolean;
  availability: 'available' | 'unavailable' | 'unknown';
  cpuUtilization: number | null;
  memoryUtilization: number | null;
  cpuCount: number | null;
  memoryTotalBytes: number | null;
  diskSystemUtilization: number | null;
  networkAvg15mBps: number | null;
  networkMax1hBps: number | null;
  tags: string[];
  interfaces: string[];
  error?: string;
}

export interface ZabbixHostsResult {
  connected: boolean;
  hosts: ZabbixHost[];
  error?: string;
}

export interface ZabbixHistoryPoint {
  clock: string;
  value: number;
}

export interface ZabbixHostHistoryResult {
  connected: boolean;
  cpu: ZabbixHistoryPoint[];
  memory: ZabbixHistoryPoint[];
  error?: string;
}

export interface ZabbixNetworkMetric {
  hostId: string;
  avg15mBps: number | null;
  max1hBps: number | null;
}

export interface ZabbixNetworkMetricsResult {
  connected: boolean;
  metrics: Record<string, ZabbixNetworkMetric>;
  error?: string;
}

export interface ZabbixVpnCenter {
  key: 'kranggan' | 'semarang1' | 'semarang2' | 'yogya';
  label: string;
  status: 'online' | 'offline' | 'unknown' | 'not-found';
  hostId: string | null;
  host: string | null;
  hostName: string | null;
  interfaces: string[];
  snmpAvailable: boolean | null;
  itemCount: number;
  activeItemCount: number;
  lastValue: string | null;
  lastItemName: string | null;
}

export interface ZabbixVpnCentersResult {
  connected: boolean;
  centers: ZabbixVpnCenter[];
  error?: string;
}

export interface ZabbixVpnInterface {
  itemId: string;
  name: string;
  key: string;
  type: 'l2tp' | 'pptp' | 'other';
  status: 'active' | 'inactive' | 'unknown';
  statusValue: string | null;
  inBps: number | null;
  outBps: number | null;
  lastValue: string | null;
}

export interface ZabbixVpnInterfaceCenter extends ZabbixVpnCenter {
  vpnInterfaces: ZabbixVpnInterface[];
}

export interface ZabbixVpnInterfacesResult {
  connected: boolean;
  centers: ZabbixVpnInterfaceCenter[];
  error?: string;
}

export type ZabbixClosinganPeriod = 'last7' | 'previousMonth';

export interface ZabbixClosinganAverage {
  hostId: string;
  cpuUtilization: number | null;
  memoryUtilization: number | null;
  cpuCount: number | null;
  memoryTotalBytes: number | null;
}

export interface ZabbixClosinganAveragesResult {
  connected: boolean;
  period: ZabbixClosinganPeriod;
  averages: Record<string, ZabbixClosinganAverage>;
  error?: string;
}

interface ZabbixProblemResponse {
  eventid: string;
  objectid?: string;
  name: string;
  severity: string;
  clock: string;
  hosts?: { host?: string; name?: string }[];
}

interface ZabbixTriggerResponse {
  triggerid: string;
  hosts?: { host?: string; name?: string }[];
}

interface ZabbixHostResponse {
  hostid: string;
  host: string;
  name: string;
  status: string;
  available?: string;
  snmp_available?: string;
  jmx_available?: string;
  ipmi_available?: string;
  error?: string;
  tags?: { tag?: string; value?: string }[];
  interfaces?: { ip?: string; dns?: string; useip?: string; main?: string }[];
}

interface ZabbixItemResponse {
  itemid?: string;
  hostid: string;
  key_: string;
  name: string;
  lastvalue?: string;
  units?: string;
  value_type?: string;
}

interface ZabbixHistoryResponse {
  itemid: string;
  clock: string;
  value: string;
}

interface ZabbixTrendResponse {
  itemid: string;
  value_avg: string;
}

const apiUrl = process.env.ZABBIX_API_URL ?? '';
const username = process.env.ZABBIX_USER ?? '';
const password = process.env.ZABBIX_PASSWORD ?? '';
const requestTimeoutMs = Number(process.env.ZABBIX_TIMEOUT_MS ?? '5000');

let authCache: { token: string; expiresAt: number } | undefined;
let requestId = 1;

const severityLabels = ['Not classified', 'Information', 'Warning', 'Average', 'High', 'Disaster'];
const historyCache = new Map<string, { expiresAt: number; data: ZabbixHostHistoryResult }>();
let summaryCache: { expiresAt: number; data: ZabbixSummary } | undefined;
const networkMetricsCache = new Map<string, { expiresAt: number; data: ZabbixNetworkMetricsResult }>();
const vpnCentersCache = new Map<string, { expiresAt: number; data: ZabbixVpnCentersResult }>();
const vpnInterfacesCache = new Map<string, { expiresAt: number; data: ZabbixVpnInterfacesResult }>();
const closinganAveragesCache = new Map<string, { expiresAt: number; data: ZabbixClosinganAveragesResult }>();

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function zabbixRequest<T>(method: string, params: unknown, auth?: string): Promise<T> {
  if (!apiUrl) {
    throw new Error('Zabbix API URL is not configured');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json-rpc',
        accept: 'application/json'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        auth,
        id: requestId++
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Zabbix API HTTP ${response.status}`);
    }

    const result = (await response.json()) as { result?: T; error?: { message?: string; data?: string } };
    if (result.error) {
      throw new Error(result.error.data || result.error.message || 'Zabbix API error');
    }

    return result.result as T;
  } finally {
    clearTimeout(timeout);
  }
}

async function getAuthToken(): Promise<string> {
  const now = Date.now();
  if (authCache && authCache.expiresAt > now) {
    return authCache.token;
  }

  if (!username || !password) {
    throw new Error('Zabbix credentials are not configured');
  }

  const token = await zabbixRequest<string>('user.login', {
    user: username,
    password
  });

  authCache = {
    token,
    expiresAt: now + 10 * 60 * 1000
  };

  return token;
}

function mapAvailability(host: Pick<ZabbixHostResponse, 'available' | 'snmp_available' | 'jmx_available' | 'ipmi_available'>): ZabbixHost['availability'] {
  const values = [host.available, host.snmp_available, host.jmx_available, host.ipmi_available].filter(Boolean);
  if (values.some((value) => value === '1')) return 'available';
  if (values.some((value) => value === '2')) return 'unavailable';
  return 'unknown';
}

function formatTag(tag: { tag?: string; value?: string }): string | undefined {
  if (!tag.tag) return undefined;
  return tag.value ? `${tag.tag}: ${tag.value}` : tag.tag;
}

function normalizePercent(value: number): number {
  return Math.max(0, Math.min(100, Number(value.toFixed(1))));
}

function getMetricValue(item?: ZabbixItemResponse): number | undefined {
  if (!item?.lastvalue) return undefined;
  const value = Number(item.lastvalue);
  return Number.isFinite(value) ? value : undefined;
}

async function getHostMetrics(hostIds: string[], token: string): Promise<Map<string, {
  cpuUtilization: number | null;
  memoryUtilization: number | null;
  cpuCount: number | null;
  memoryTotalBytes: number | null;
  diskSystemUtilization: number | null;
  networkAvg15mBps: number | null;
  networkMax1hBps: number | null;
}>> {
  const metrics = new Map<string, {
    cpuUtilization: number | null;
    memoryUtilization: number | null;
    cpuCount: number | null;
    memoryTotalBytes: number | null;
    diskSystemUtilization: number | null;
    networkAvg15mBps: number | null;
    networkMax1hBps: number | null;
  }>();
  hostIds.forEach((hostId) => metrics.set(hostId, {
    cpuUtilization: null,
    memoryUtilization: null,
    cpuCount: null,
    memoryTotalBytes: null,
    diskSystemUtilization: null,
    networkAvg15mBps: null,
    networkMax1hBps: null
  }));

  if (hostIds.length === 0) return metrics;

  const items = await zabbixRequest<ZabbixItemResponse[]>('item.get', {
    output: ['hostid', 'key_', 'name', 'lastvalue'],
    hostids: hostIds,
    monitored: true,
    searchByAny: true,
    search: {
      key_: [
        'system.cpu.util',
        'system.cpu.num',
        'vm.memory.size',
        'vm.memory.util',
        'vm.memory.total',
        'vm.memory.used',
        'vfs.fs.size[/,pused]',
        'vfs.fs.pused['
      ]
    }
  }, token);

  const byHost = new Map<string, ZabbixItemResponse[]>();
  for (const item of items) {
    byHost.set(item.hostid, [...(byHost.get(item.hostid) ?? []), item]);
  }

  for (const [hostId, hostItems] of byHost.entries()) {
    const cpuIdle = hostItems.find((item) => item.key_.startsWith('system.cpu.util') && item.key_.includes('idle'));
    const cpuUtil = hostItems.find((item) => item.key_ === 'system.cpu.util');
    const cpuLoads = hostItems.filter((item) => item.key_.startsWith('system.cpu.util[hrProcessorLoad.'));
    const cpuNum = hostItems.find((item) => item.key_ === 'system.cpu.num');
    const memPused = hostItems.find((item) => item.key_ === 'vm.memory.size[pused]');
    const memPavailable = hostItems.find((item) => item.key_ === 'vm.memory.size[pavailable]');
    const memUsed = hostItems.find((item) => item.key_ === 'vm.memory.size[used]') ?? hostItems.find((item) => item.key_.startsWith('vm.memory.used['));
    const memTotal = hostItems.find((item) => item.key_ === 'vm.memory.size[total]') ?? hostItems.find((item) => item.key_.startsWith('vm.memory.total['));
    const memUtil = hostItems.find((item) => item.key_.startsWith('vm.memory.util['));
    const diskSystemPused = hostItems.find((item) => item.key_ === 'vfs.fs.size[/,pused]') ?? hostItems.find((item) => item.key_.startsWith('vfs.fs.pused['));

    const idleValue = getMetricValue(cpuIdle);
    const cpuLoadValues = cpuLoads.map(getMetricValue).filter((value) => value !== undefined) as number[];
    const avgCpuLoad = cpuLoadValues.length ? cpuLoadValues.reduce((sum, value) => sum + value, 0) / cpuLoadValues.length : undefined;
    const cpuValue = idleValue !== undefined ? 100 - idleValue : getMetricValue(cpuUtil) ?? avgCpuLoad;
    const memPusedValue = getMetricValue(memPused);
    const memPavailableValue = getMetricValue(memPavailable);
    const cpuNumValue = getMetricValue(cpuNum);
    const memUsedValue = getMetricValue(memUsed);
    const memTotalValue = getMetricValue(memTotal);
    const memUtilValue = getMetricValue(memUtil);
    const diskSystemValue = getMetricValue(diskSystemPused);
    const memoryValue = memUtilValue ?? memPusedValue ?? (memPavailableValue !== undefined ? 100 - memPavailableValue : undefined) ?? (
      memUsedValue !== undefined && memTotalValue ? (memUsedValue / memTotalValue) * 100 : undefined
    );

    metrics.set(hostId, {
      cpuUtilization: cpuValue !== undefined ? normalizePercent(cpuValue) : null,
      memoryUtilization: memoryValue !== undefined ? normalizePercent(memoryValue) : null,
      cpuCount: cpuNumValue !== undefined ? Math.round(cpuNumValue) : cpuLoadValues.length || null,
      memoryTotalBytes: memTotalValue !== undefined ? memTotalValue : null,
      diskSystemUtilization: diskSystemValue !== undefined ? normalizePercent(diskSystemValue) : null,
      networkAvg15mBps: null,
      networkMax1hBps: null
    });
  }

  return metrics;
}

async function getNetworkTrafficMetrics(hostIds: string[], token: string): Promise<Map<string, { avg15mBps: number | null; max1hBps: number | null }>> {
  const result = new Map<string, { avg15mBps: number | null; max1hBps: number | null }>();
  hostIds.forEach((hostId) => result.set(hostId, { avg15mBps: null, max1hBps: null }));
  if (hostIds.length === 0) return result;

  const items = (await zabbixRequest<ZabbixItemResponse[]>('item.get', {
    output: ['itemid', 'hostid', 'key_', 'name', 'units', 'value_type', 'lastvalue'],
    hostids: hostIds,
    monitored: true,
    searchByAny: true,
    search: {
      key_: ['net.if.in[', 'net.if.out[']
    }
  }, token)).filter((item) => item.itemid && item.hostid && item.units === 'bps' && item.value_type === '3' && (
    item.key_.startsWith('net.if.in[') || item.key_.startsWith('net.if.out[')
  ) && !item.key_.includes('errors') && !item.key_.includes('dropped'));

  const itemIdToHost = new Map(items.map((item) => [item.itemid as string, item.hostid]));
  const itemIds = [...itemIdToHost.keys()];
  if (itemIds.length === 0) return result;

  // Fallback: show current total interface traffic even if history query is slow/unavailable.
  const currentByHost = new Map<string, number>();
  for (const item of items) {
    const value = Number(item.lastvalue);
    if (!Number.isFinite(value)) continue;
    currentByHost.set(item.hostid, (currentByHost.get(item.hostid) ?? 0) + value);
  }
  for (const [hostId, currentTraffic] of currentByHost.entries()) {
    result.set(hostId, { avg15mBps: currentTraffic, max1hBps: currentTraffic });
  }

  const now = Math.floor(Date.now() / 1000);
  const oneHourAgo = now - 60 * 60;
  const fifteenMinutesAgo = now - 15 * 60;
  const history: ZabbixHistoryResponse[] = [];
  for (const itemIdChunk of chunkArray(itemIds, 500)) {
    try {
      const chunkHistory = await zabbixRequest<ZabbixHistoryResponse[]>('history.get', {
        output: ['itemid', 'clock', 'value'],
        history: 3,
        itemids: itemIdChunk,
        time_from: oneHourAgo,
        sortfield: 'clock',
        sortorder: 'ASC'
      }, token);
      history.push(...chunkHistory);
    } catch (error) {
      console.error('Zabbix network history chunk failed', error);
    }
  }

  const bucketsByHost = new Map<string, Map<number, number>>();
  for (const point of history) {
    const hostId = itemIdToHost.get(point.itemid);
    const value = Number(point.value);
    const clock = Number(point.clock);
    if (!hostId || !Number.isFinite(value) || !Number.isFinite(clock)) continue;

    const bucket = Math.floor(clock / 60) * 60;
    const hostBuckets = bucketsByHost.get(hostId) ?? new Map<number, number>();
    hostBuckets.set(bucket, (hostBuckets.get(bucket) ?? 0) + value);
    bucketsByHost.set(hostId, hostBuckets);
  }

  for (const [hostId, buckets] of bucketsByHost.entries()) {
    const values1h = [...buckets.entries()].map(([, value]) => value);
    const values15m = [...buckets.entries()]
      .filter(([clock]) => clock >= fifteenMinutesAgo)
      .map(([, value]) => value);

    result.set(hostId, {
      avg15mBps: values15m.length ? values15m.reduce((sum, value) => sum + value, 0) / values15m.length : null,
      max1hBps: values1h.length ? Math.max(...values1h) : null
    });
  }

  return result;
}

function mapHistoryPoints(items: ZabbixHistoryResponse[], transform: (value: number) => number): ZabbixHistoryPoint[] {
  return items
    .map((item) => ({
      clock: new Date(Number(item.clock) * 1000).toISOString(),
      value: normalizePercent(transform(Number(item.value)))
    }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => new Date(a.clock).getTime() - new Date(b.clock).getTime());
}

async function getMetricHistoryItems(hostId: string, token: string): Promise<{
  cpu?: ZabbixItemResponse;
  memory?: ZabbixItemResponse;
  memoryMode: 'used' | 'available' | 'none';
}> {
  const items = await zabbixRequest<ZabbixItemResponse[]>('item.get', {
    output: ['itemid', 'hostid', 'key_', 'name', 'lastvalue'],
    hostids: [hostId],
    monitored: true,
    filter: {
      key_: [
        'system.cpu.util[,idle]',
        'system.cpu.util',
        'vm.memory.size[pused]',
        'vm.memory.size[pavailable]'
      ]
    }
  }, token);

  const cpuIdle = items.find((item) => item.key_ === 'system.cpu.util[,idle]');
  const cpuUtil = items.find((item) => item.key_ === 'system.cpu.util');
  const memPused = items.find((item) => item.key_ === 'vm.memory.size[pused]');
  const memPavailable = items.find((item) => item.key_ === 'vm.memory.size[pavailable]');

  return {
    cpu: cpuIdle ?? cpuUtil,
    memory: memPused ?? memPavailable,
    memoryMode: memPused ? 'used' : memPavailable ? 'available' : 'none'
  };
}

function mapHost(host: ZabbixHostResponse, metrics?: {
  cpuUtilization: number | null;
  memoryUtilization: number | null;
  cpuCount: number | null;
  memoryTotalBytes: number | null;
  diskSystemUtilization: number | null;
  networkAvg15mBps: number | null;
  networkMax1hBps: number | null;
}): ZabbixHost {
  return {
    hostId: host.hostid,
    host: host.host,
    name: host.name,
    enabled: host.status === '0',
    availability: mapAvailability(host),
    cpuUtilization: metrics?.cpuUtilization ?? null,
    memoryUtilization: metrics?.memoryUtilization ?? null,
    cpuCount: metrics?.cpuCount ?? null,
    memoryTotalBytes: metrics?.memoryTotalBytes ?? null,
    diskSystemUtilization: metrics?.diskSystemUtilization ?? null,
    networkAvg15mBps: metrics?.networkAvg15mBps ?? null,
    networkMax1hBps: metrics?.networkMax1hBps ?? null,
    tags: (host.tags?.map(formatTag).filter(Boolean) as string[] | undefined) ?? [],
    interfaces: (host.interfaces?.map((item) => item.useip === '1' ? item.ip : item.dns).filter(Boolean) as string[] | undefined) ?? [],
    error: host.error || undefined
  };
}

function mapProblem(problem: ZabbixProblemResponse, hostMap = new Map<string, string[]>()): ZabbixProblem {
  const severity = Number(problem.severity);
  const mappedHosts = problem.objectid ? hostMap.get(problem.objectid) : undefined;

  return {
    eventId: problem.eventid,
    name: problem.name,
    severity,
    severityLabel: severityLabels[severity] ?? 'Unknown',
    clock: new Date(Number(problem.clock) * 1000).toISOString(),
    hosts: mappedHosts ?? problem.hosts?.map((host) => host.name || host.host || 'Unknown host') ?? []
  };
}

async function getProblemHostMap(problems: ZabbixProblemResponse[], token: string): Promise<Map<string, string[]>> {
  const triggerIds = [...new Set(problems.map((problem) => problem.objectid).filter(Boolean) as string[])];
  const hostMap = new Map<string, string[]>();

  if (triggerIds.length === 0) return hostMap;

  const triggers = await zabbixRequest<ZabbixTriggerResponse[]>('trigger.get', {
    output: ['triggerid'],
    triggerids: triggerIds,
    selectHosts: ['host', 'name']
  }, token);

  for (const trigger of triggers) {
    hostMap.set(
      trigger.triggerid,
      trigger.hosts?.map((host) => host.name || host.host || 'Unknown host').filter(Boolean) as string[] ?? []
    );
  }

  return hostMap;
}

function getClosinganPeriodRange(period: ZabbixClosinganPeriod): { from: number; till: number } {
  const now = new Date();
  if (period === 'previousMonth') {
    const fromDate = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const tillDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { from: Math.floor(fromDate.getTime() / 1000), till: Math.floor(tillDate.getTime() / 1000) };
  }

  return {
    from: Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000),
    till: Math.floor(Date.now() / 1000)
  };
}

function average(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export async function getZabbixClosinganAverages(period: ZabbixClosinganPeriod): Promise<ZabbixClosinganAveragesResult> {
  const cached = closinganAveragesCache.get(period);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const token = await getAuthToken();
    const items = await zabbixRequest<ZabbixItemResponse[]>('item.get', {
      output: ['itemid', 'hostid', 'key_', 'lastvalue'],
      monitored: true,
      searchByAny: true,
      search: {
        key_: [
          'system.cpu.util',
          'system.cpu.num',
          'vm.memory.size',
          'vm.memory.util',
          'vm.memory.total',
          'vm.memory.used'
        ]
      }
    }, token);

    const itemIds = items.map((item) => item.itemid).filter(Boolean) as string[];
    const { from, till } = getClosinganPeriodRange(period);
    const trends: ZabbixTrendResponse[] = [];

    const trendChunkSize = period === 'previousMonth' ? 50 : 100;
    for (const itemIdChunk of chunkArray(itemIds, trendChunkSize)) {
      try {
        const chunkTrends = await zabbixRequest<ZabbixTrendResponse[]>('trend.get', {
          output: ['itemid', 'value_avg'],
          itemids: itemIdChunk,
          time_from: from,
          time_till: till
        }, token);
        trends.push(...chunkTrends);
      } catch (error) {
        console.error(`Zabbix closingan trend chunk failed (${period}, ${itemIdChunk.length} items)`, error);
      }
    }

    const trendValuesByItem = new Map<string, number[]>();
    for (const trend of trends) {
      const value = Number(trend.value_avg);
      if (!Number.isFinite(value)) continue;
      trendValuesByItem.set(trend.itemid, [...(trendValuesByItem.get(trend.itemid) ?? []), value]);
    }

    const valuesByHost = new Map<string, { cpuIdle?: number; cpuUtil?: number; cpuCount?: number; cpuLoadCount?: number; cpuLoadValues?: number[]; memPused?: number; memPavailable?: number; memUtil?: number; memTotal?: number }>();
    for (const item of items) {
      if (!item.itemid) continue;
      const avgValue = average(trendValuesByItem.get(item.itemid) ?? []);
      const value = avgValue ?? getMetricValue(item);
      if (value === undefined) continue;

      const hostValues = valuesByHost.get(item.hostid) ?? {};
      if (item.key_ === 'system.cpu.util[,idle]') hostValues.cpuIdle = value;
      if (item.key_ === 'system.cpu.util') hostValues.cpuUtil = value;
      if (item.key_ === 'system.cpu.num') hostValues.cpuCount = value;
      if (item.key_.startsWith('system.cpu.util[hrProcessorLoad.')) {
        hostValues.cpuLoadCount = (hostValues.cpuLoadCount ?? 0) + 1;
        hostValues.cpuLoadValues = [...(hostValues.cpuLoadValues ?? []), value];
      }
      if (item.key_ === 'vm.memory.size[pused]') hostValues.memPused = value;
      if (item.key_ === 'vm.memory.size[pavailable]') hostValues.memPavailable = value;
      if (item.key_.startsWith('vm.memory.util[')) hostValues.memUtil = value;
      if (item.key_ === 'vm.memory.size[total]' || item.key_.startsWith('vm.memory.total[')) hostValues.memTotal = value;
      valuesByHost.set(item.hostid, hostValues);
    }

    const averages: Record<string, ZabbixClosinganAverage> = {};
    for (const [hostId, values] of valuesByHost.entries()) {
      const avgCpuLoad = values.cpuLoadValues?.length ? average(values.cpuLoadValues) : undefined;
      const cpuValue = values.cpuIdle !== undefined ? 100 - values.cpuIdle : values.cpuUtil ?? avgCpuLoad;
      const memoryValue = values.memUtil ?? values.memPused ?? (values.memPavailable !== undefined ? 100 - values.memPavailable : undefined);
      averages[hostId] = {
        hostId,
        cpuUtilization: cpuValue !== undefined ? normalizePercent(cpuValue) : null,
        memoryUtilization: memoryValue !== undefined ? normalizePercent(memoryValue) : null,
        cpuCount: values.cpuCount !== undefined ? Math.round(values.cpuCount) : values.cpuLoadCount ?? null,
        memoryTotalBytes: values.memTotal ?? null
      };
    }

    const data = { connected: true, period, averages } satisfies ZabbixClosinganAveragesResult;
    closinganAveragesCache.set(period, { expiresAt: Date.now() + 10 * 60 * 1000, data });
    return data;
  } catch (error) {
    console.error('Zabbix closingan averages failed', error);
    return {
      connected: false,
      period,
      averages: {},
      error: error instanceof Error ? error.message : 'Zabbix closingan averages failed'
    };
  }
}

const vpnCenterConfigs: { key: ZabbixVpnCenter['key']; label: string; patterns: RegExp[] }[] = [
  { key: 'kranggan', label: 'Kranggan', patterns: [/kranggan/i, /krg/i] },
  { key: 'semarang1', label: 'Semarang 1', patterns: [/semarang\s*1/i, /semarang.*01/i, /smg\s*1/i, /smg.*01/i] },
  { key: 'semarang2', label: 'Semarang 2', patterns: [/semarang\s*2/i, /semarang.*02/i, /smg\s*2/i, /smg.*02/i] },
  { key: 'yogya', label: 'Mikrotik Yogya', patterns: [/yogya/i, /yogyakarta/i, /jogja/i] }
];

function scoreVpnHost(host: ZabbixHostResponse, patterns: RegExp[]): number {
  const haystack = [
    host.host,
    host.name,
    host.tags?.map(formatTag).join(' '),
    host.interfaces?.map((item) => item.useip === '1' ? item.ip : item.dns).join(' ')
  ].filter(Boolean).join(' ');

  let score = 0;
  if (patterns.some((pattern) => pattern.test(haystack))) score += 10;
  if (/mikrotik|router|vpn|gateway/i.test(haystack)) score += 5;
  if (host.snmp_available === '1') score += 3;
  if (host.status === '0') score += 1;
  return score;
}

function mapVpnStatus(host?: ZabbixHostResponse, activeItemCount = 0, itemCount = 0): ZabbixVpnCenter['status'] {
  if (!host) return 'not-found';
  if (host.snmp_available === '1') return 'online';
  if (host.snmp_available === '2') return 'offline';
  if (activeItemCount > 0) return 'online';
  if (itemCount > 0) return 'unknown';
  return mapAvailability(host) === 'available' ? 'online' : mapAvailability(host) === 'unavailable' ? 'offline' : 'unknown';
}

export async function getZabbixVpnCenters(): Promise<ZabbixVpnCentersResult> {
  const cached = vpnCentersCache.get('centers');
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const emptyCenters = vpnCenterConfigs.map((center) => ({
    key: center.key,
    label: center.label,
    status: 'not-found' as const,
    hostId: null,
    host: null,
    hostName: null,
    interfaces: [],
    snmpAvailable: null,
    itemCount: 0,
    activeItemCount: 0,
    lastValue: null,
    lastItemName: null
  }));

  try {
    const token = await getAuthToken();
    const hosts = await zabbixRequest<ZabbixHostResponse[]>('host.get', {
      output: ['hostid', 'host', 'name', 'status', 'available', 'snmp_available', 'jmx_available', 'ipmi_available', 'error'],
      selectTags: ['tag', 'value'],
      selectInterfaces: ['ip', 'dns', 'useip', 'main'],
      sortfield: 'name'
    }, token);

    const selectedHosts = vpnCenterConfigs.map((center) => {
      const candidates = hosts
        .map((host) => ({ host, score: scoreVpnHost(host, center.patterns) }))
        .filter((candidate) => candidate.score >= 10)
        .sort((a, b) => b.score - a.score);
      return { center, host: candidates[0]?.host };
    });

    const hostIds = selectedHosts.map((entry) => entry.host?.hostid).filter(Boolean) as string[];
    const itemsByHost = new Map<string, ZabbixItemResponse[]>();
    if (hostIds.length > 0) {
      const items = await zabbixRequest<ZabbixItemResponse[]>('item.get', {
        output: ['itemid', 'hostid', 'key_', 'name', 'lastvalue'],
        hostids: hostIds,
        monitored: true,
        searchByAny: true,
        search: {
          name: ['vpn', 'l2tp', 'ipsec', 'pptp', 'sstp', 'ovpn', 'wireguard', 'tunnel', 'eoip'],
          key_: ['vpn', 'l2tp', 'ipsec', 'pptp', 'sstp', 'ovpn', 'wireguard', 'tunnel', 'eoip']
        }
      }, token);

      for (const item of items) {
        itemsByHost.set(item.hostid, [...(itemsByHost.get(item.hostid) ?? []), item]);
      }
    }

    const centers = selectedHosts.map(({ center, host }) => {
      const items = host ? itemsByHost.get(host.hostid) ?? [] : [];
      const activeItems = items.filter((item) => {
        const value = Number(item.lastvalue);
        if (!Number.isFinite(value)) return Boolean(item.lastvalue && item.lastvalue !== '0');
        return value > 0;
      });
      const latestItem = activeItems[0] ?? items[0];

      return {
        key: center.key,
        label: center.label,
        status: mapVpnStatus(host, activeItems.length, items.length),
        hostId: host?.hostid ?? null,
        host: host?.host ?? null,
        hostName: host?.name ?? null,
        interfaces: (host?.interfaces?.map((item) => item.useip === '1' ? item.ip : item.dns).filter(Boolean) as string[] | undefined) ?? [],
        snmpAvailable: host?.snmp_available === '1' ? true : host?.snmp_available === '2' ? false : null,
        itemCount: items.length,
        activeItemCount: activeItems.length,
        lastValue: latestItem?.lastvalue ?? null,
        lastItemName: latestItem?.name ?? null
      } satisfies ZabbixVpnCenter;
    });

    const data = { connected: true, centers } satisfies ZabbixVpnCentersResult;
    vpnCentersCache.set('centers', { expiresAt: Date.now() + 2 * 60 * 1000, data });
    return data;
  } catch (error) {
    console.error('Zabbix VPN centers failed', error);
    return {
      connected: false,
      centers: emptyCenters,
      error: error instanceof Error ? error.message : 'Zabbix VPN centers failed'
    };
  }
}

function mapVpnItemType(item: ZabbixItemResponse): ZabbixVpnInterface['type'] {
  const haystack = `${item.name} ${item.key_}`;
  if (/l2tp/i.test(haystack)) return 'l2tp';
  if (/pptp/i.test(haystack)) return 'pptp';
  return 'other';
}

function extractVpnInterfaceName(item: ZabbixItemResponse): string {
  const angleMatch = item.name.match(/Interface\s+<([^>]+)>/i);
  if (angleMatch?.[1]) return angleMatch[1].trim();

  const plainMatch = item.name.match(/Interface\s+(.+?)\(\)/i);
  if (plainMatch?.[1]) return plainMatch[1].trim();

  return item.name
    .replace(/:\s*(Bits received|Bits sent|Operational status|Speed|Interface type|Inbound packets.*|Outbound packets.*)$/i, '')
    .replace(/\(\):\s*.*/i, '')
    .trim();
}

function mapVpnAggregatedStatus(statusValue: string | null, inBps: number | null, outBps: number | null): ZabbixVpnInterface['status'] {
  if (statusValue !== null && statusValue !== '') {
    const value = Number(statusValue);
    // SNMP ifOperStatus: 1=up, 2=down. Many dynamic MikroTik interfaces report 0 while stale/discovered.
    if (value === 1) return 'active';
    if (value === 2) return 'inactive';
    if (/up|active|running|yes|true|connected/i.test(statusValue)) return 'active';
    if (/down|inactive|no|false|disconnected/i.test(statusValue)) return 'inactive';
  }

  if ((inBps ?? 0) > 0 || (outBps ?? 0) > 0) return 'active';
  return 'unknown';
}

export async function getZabbixVpnInterfaces(): Promise<ZabbixVpnInterfacesResult> {
  const cached = vpnInterfacesCache.get('interfaces');
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const centersResult = await getZabbixVpnCenters();
    if (!centersResult.connected) {
      return { connected: false, centers: centersResult.centers.map((center) => ({ ...center, vpnInterfaces: [] })), error: centersResult.error };
    }

    const token = await getAuthToken();
    const hostIds = centersResult.centers.map((center) => center.hostId).filter(Boolean) as string[];
    const interfacesByHost = new Map<string, ZabbixVpnInterface[]>();

    if (hostIds.length > 0) {
      const items = await zabbixRequest<ZabbixItemResponse[]>('item.get', {
        output: ['itemid', 'hostid', 'key_', 'name', 'lastvalue'],
        hostids: hostIds,
        monitored: true,
        searchByAny: true,
        search: {
          name: ['l2tp', 'pptp'],
          key_: ['l2tp', 'pptp']
        },
        sortfield: 'name'
      }, token);

      const grouped = new Map<string, {
        hostId: string;
        itemId: string;
        name: string;
        key: string;
        type: ZabbixVpnInterface['type'];
        statusValue: string | null;
        inBps: number | null;
        outBps: number | null;
        lastValue: string | null;
      }>();

      for (const item of items) {
        if (!item.itemid) continue;
        const interfaceName = extractVpnInterfaceName(item);
        const groupKey = `${item.hostid}::${interfaceName.toLowerCase()}`;
        const current = grouped.get(groupKey) ?? {
          hostId: item.hostid,
          itemId: item.itemid,
          name: interfaceName,
          key: item.key_,
          type: mapVpnItemType(item),
          statusValue: null,
          inBps: null,
          outBps: null,
          lastValue: null
        };

        const numericValue = Number(item.lastvalue);
        const haystack = `${item.name} ${item.key_}`;
        if (/Operational status|net\.if\.status/i.test(haystack)) current.statusValue = item.lastvalue ?? null;
        if (/Bits received|net\.if\.in\[/i.test(haystack) && Number.isFinite(numericValue)) current.inBps = Math.max(current.inBps ?? 0, numericValue);
        if (/Bits sent|net\.if\.out\[/i.test(haystack) && Number.isFinite(numericValue)) current.outBps = Math.max(current.outBps ?? 0, numericValue);
        if (item.lastvalue !== undefined) current.lastValue = item.lastvalue;
        if (current.type === 'other') current.type = mapVpnItemType(item);

        grouped.set(groupKey, current);
      }

      for (const row of grouped.values()) {
        const vpnInterface: ZabbixVpnInterface = {
          itemId: row.itemId,
          name: row.name,
          key: row.key,
          type: row.type,
          status: mapVpnAggregatedStatus(row.statusValue, row.inBps, row.outBps),
          statusValue: row.statusValue,
          inBps: row.inBps,
          outBps: row.outBps,
          lastValue: row.lastValue
        };
        interfacesByHost.set(row.hostId, [...(interfacesByHost.get(row.hostId) ?? []), vpnInterface]);
      }

      for (const [hostId, rows] of interfacesByHost.entries()) {
        interfacesByHost.set(hostId, rows.sort((a, b) => a.name.localeCompare(b.name)));
      }
    }

    const centers = centersResult.centers.map((center) => ({
      ...center,
      vpnInterfaces: center.hostId ? interfacesByHost.get(center.hostId) ?? [] : []
    }));

    const data = { connected: true, centers } satisfies ZabbixVpnInterfacesResult;
    vpnInterfacesCache.set('interfaces', { expiresAt: Date.now() + 2 * 60 * 1000, data });
    return data;
  } catch (error) {
    console.error('Zabbix VPN interfaces failed', error);
    return {
      connected: false,
      centers: [],
      error: error instanceof Error ? error.message : 'Zabbix VPN interfaces failed'
    };
  }
}

export async function getZabbixNetworkMetrics(): Promise<ZabbixNetworkMetricsResult> {
  const cached = networkMetricsCache.get('all');
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const token = await getAuthToken();
    const hosts = await zabbixRequest<ZabbixHostResponse[]>('host.get', {
      output: ['hostid', 'host', 'name', 'status']
    }, token);
    const metricsMap = await getNetworkTrafficMetrics(hosts.map((host) => host.hostid), token);
    const metrics = Object.fromEntries([...metricsMap.entries()].map(([hostId, metric]) => [hostId, { hostId, ...metric }]));
    const data = { connected: true, metrics } satisfies ZabbixNetworkMetricsResult;
    networkMetricsCache.set('all', { expiresAt: Date.now() + 2 * 60 * 1000, data });
    return data;
  } catch (error) {
    console.error('Zabbix network metrics failed', error);
    return {
      connected: false,
      metrics: {},
      error: error instanceof Error ? error.message : 'Zabbix network metrics failed'
    };
  }
}

export async function getZabbixHosts(): Promise<ZabbixHostsResult> {
  try {
    const token = await getAuthToken();
    const hosts = await zabbixRequest<ZabbixHostResponse[]>('host.get', {
      output: ['hostid', 'host', 'name', 'status', 'available', 'snmp_available', 'jmx_available', 'ipmi_available', 'error'],
      selectTags: ['tag', 'value'],
      selectInterfaces: ['ip', 'dns', 'useip', 'main'],
      sortfield: 'name'
    }, token);

    const metrics = await getHostMetrics(hosts.map((host) => host.hostid), token).catch((error) => {
      console.error('Zabbix host metrics failed', error);
      return new Map<string, {
        cpuUtilization: number | null;
        memoryUtilization: number | null;
        cpuCount: number | null;
        memoryTotalBytes: number | null;
        diskSystemUtilization: number | null;
        networkAvg15mBps: number | null;
        networkMax1hBps: number | null;
      }>();
    });

    return {
      connected: true,
      hosts: hosts.map((host) => mapHost(host, metrics.get(host.hostid)))
    };
  } catch (error) {
    console.error('Zabbix hosts failed', error);
    return {
      connected: false,
      hosts: [],
      error: error instanceof Error ? error.message : 'Zabbix hosts failed'
    };
  }
}

export async function getZabbixHostHistory(hostId: string): Promise<ZabbixHostHistoryResult> {
  const cached = historyCache.get(hostId);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const token = await getAuthToken();
    const metricItems = await getMetricHistoryItems(hostId, token);
    const itemIds = [metricItems.cpu?.itemid, metricItems.memory?.itemid].filter(Boolean) as string[];

    if (itemIds.length === 0) {
      return {
        connected: true,
        cpu: [],
        memory: [],
        error: 'No CPU/RAM history items found for this host'
      };
    }

    const fifteenMinutesAgo = Math.floor(Date.now() / 1000) - 15 * 60;
    const history = await zabbixRequest<ZabbixHistoryResponse[]>('history.get', {
      output: ['itemid', 'clock', 'value'],
      history: 0,
      itemids: itemIds,
      time_from: fifteenMinutesAgo,
      sortfield: 'clock',
      sortorder: 'ASC'
    }, token);

    const cpuHistory = metricItems.cpu?.itemid
      ? history.filter((item) => item.itemid === metricItems.cpu?.itemid)
      : [];
    const memoryHistory = metricItems.memory?.itemid
      ? history.filter((item) => item.itemid === metricItems.memory?.itemid)
      : [];

    const cpuIsIdle = metricItems.cpu?.key_ === 'system.cpu.util[,idle]';
    const data = {
      connected: true,
      cpu: mapHistoryPoints(cpuHistory, (value) => cpuIsIdle ? 100 - value : value),
      memory: mapHistoryPoints(memoryHistory, (value) => metricItems.memoryMode === 'available' ? 100 - value : value)
    } satisfies ZabbixHostHistoryResult;

    historyCache.set(hostId, { expiresAt: Date.now() + 30 * 1000, data });
    return data;
  } catch (error) {
    console.error('Zabbix host history failed', error);
    return {
      connected: false,
      cpu: [],
      memory: [],
      error: error instanceof Error ? error.message : 'Zabbix host history failed'
    };
  }
}

export async function getZabbixProblems(limit = 100): Promise<{ connected: boolean; problems: ZabbixProblem[]; error?: string }> {
  try {
    const token = await getAuthToken();
    const problems = await zabbixRequest<ZabbixProblemResponse[]>('problem.get', {
      output: ['eventid', 'objectid', 'name', 'severity', 'clock'],
      recent: false,
      sortfield: ['eventid'],
      sortorder: 'DESC',
      limit
    }, token);
    const hostMap = await getProblemHostMap(problems, token);

    return {
      connected: true,
      problems: problems.map((problem) => mapProblem(problem, hostMap))
    };
  } catch (error) {
    console.error('Zabbix problems failed', error);
    return {
      connected: false,
      problems: [],
      error: error instanceof Error ? error.message : 'Zabbix problems failed'
    };
  }
}

export async function getZabbixSummary(): Promise<ZabbixSummary> {
  if (summaryCache && summaryCache.expiresAt > Date.now()) return summaryCache.data;

  try {
    const token = await getAuthToken();

    const [hostCount, availableHostCount, problemCount, highProblems, problems] = await Promise.all([
      zabbixRequest<string>('host.get', { countOutput: true }, token),
      zabbixRequest<string>('host.get', { countOutput: true, filter: { available: '1' } }, token),
      zabbixRequest<string>('problem.get', { countOutput: true, recent: false }, token),
      zabbixRequest<string>('problem.get', { countOutput: true, recent: false, severities: [4, 5] }, token),
      zabbixRequest<ZabbixProblemResponse[]>('problem.get', {
        output: ['eventid', 'objectid', 'name', 'severity', 'clock'],
        recent: false,
        sortfield: ['eventid'],
        sortorder: 'DESC',
        limit: 5
      }, token)
    ]);
    const hostMap = await getProblemHostMap(problems, token);

    const data = {
      connected: true,
      hostCount: Number(hostCount),
      availableHostCount: Number(availableHostCount),
      problemCount: Number(problemCount),
      highProblemCount: Number(highProblems),
      problems: problems.map((problem) => mapProblem(problem, hostMap))
    } satisfies ZabbixSummary;
    summaryCache = { expiresAt: Date.now() + 30 * 1000, data };
    return data;
  } catch (error) {
    console.error('Zabbix integration failed', error);
    return {
      connected: false,
      hostCount: 0,
      availableHostCount: 0,
      problemCount: 0,
      highProblemCount: 0,
      problems: [],
      error: error instanceof Error ? error.message : 'Zabbix integration failed'
    };
  }
}
