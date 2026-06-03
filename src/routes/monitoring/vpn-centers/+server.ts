import { json } from '@sveltejs/kit';
import { getZabbixVpnCenters } from '$lib/server/zabbix';

export async function GET() {
  return json(await getZabbixVpnCenters());
}
