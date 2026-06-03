import { getClosinganSnapshot } from '$lib/server/closingan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  return {
    snapshots: {
      last7: getClosinganSnapshot('last7'),
      previousMonth: getClosinganSnapshot('previousMonth')
    }
  };
};
