import { json } from '@sveltejs/kit';
import { getUptimeKumaMonitorHistory } from '$lib/server/uptime-kuma';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const monitorId = url.searchParams.get('monitorId')?.trim();

  if (!monitorId) {
    return json({ connected: false, monitorId: '', avgPing24h: null, maxPing24h: null, uptime24h: null, beatCount: 0, spikeThresholdMs: 100, spikeCount24h: 0, recentSpikes: [], error: 'monitorId is required' }, { status: 400 });
  }

  const result = await getUptimeKumaMonitorHistory(monitorId);
  return json(result, { status: result.connected ? 200 : 502 });
};
