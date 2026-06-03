import { getZabbixVpnInterfaces } from '$lib/server/zabbix';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const vpnInterfaces = await getZabbixVpnInterfaces();
  return { vpnInterfaces };
};
