import { json } from '@sveltejs/kit';
import { getZabbixNetworkMetrics } from '$lib/server/zabbix';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  const result = await getZabbixNetworkMetrics();
  return json(result, { status: result.connected ? 200 : 502 });
};
