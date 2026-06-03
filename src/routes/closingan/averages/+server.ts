import { json } from '@sveltejs/kit';
import { getZabbixClosinganAverages, type ZabbixClosinganPeriod } from '$lib/server/zabbix';
import type { RequestHandler } from './$types';

function parsePeriod(value: string | null): ZabbixClosinganPeriod {
  return value === 'previousMonth' ? 'previousMonth' : 'last7';
}

export const GET: RequestHandler = async ({ url }) => {
  const period = parsePeriod(url.searchParams.get('period'));
  const result = await getZabbixClosinganAverages(period);
  return json(result, { status: result.connected ? 200 : 502 });
};
