import { json } from '@sveltejs/kit';
import { refreshClosinganSnapshot } from '$lib/server/closingan';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url }) => {
  const body = await request.json().catch(() => ({})) as { period?: string };
  const period = body.period ?? url.searchParams.get('period');
  const result = await refreshClosinganSnapshot(period);
  return json(result, { status: result.connected ? 200 : 502 });
};
