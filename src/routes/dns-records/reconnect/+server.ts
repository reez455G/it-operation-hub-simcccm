import { json } from '@sveltejs/kit';
import { getUptimeKumaDnsMonitors, resetUptimeKumaCaches } from '$lib/server/uptime-kuma';

export async function POST() {
  resetUptimeKumaCaches();
  const result = await getUptimeKumaDnsMonitors();
  return json(result);
}
