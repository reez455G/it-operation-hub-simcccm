import { json } from '@sveltejs/kit';
import { getZabbixHostHistory } from '$lib/server/zabbix';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const hostId = url.searchParams.get('hostId')?.trim();

  if (!hostId) {
    return json({ connected: false, cpu: [], memory: [], error: 'hostId is required' }, { status: 400 });
  }

  const result = await getZabbixHostHistory(hostId);
  return json(result, { status: result.connected ? 200 : 502 });
};
