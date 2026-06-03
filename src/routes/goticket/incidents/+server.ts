import { json } from '@sveltejs/kit';
import { getOpenIncidentsStatus } from '$lib/server/goticket';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  const result = await getOpenIncidentsStatus(5);
  return json(result);
};
