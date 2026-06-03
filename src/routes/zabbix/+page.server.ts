import { getZabbixHosts } from '$lib/server/zabbix';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const zabbixHosts = await getZabbixHosts();
  return { zabbixHosts };
};
