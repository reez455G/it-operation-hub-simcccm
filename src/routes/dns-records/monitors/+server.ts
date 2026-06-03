import { json } from '@sveltejs/kit';
import { getUptimeKumaDnsMonitors } from '$lib/server/uptime-kuma';

export async function GET() {
  return json(await getUptimeKumaDnsMonitors());
}
