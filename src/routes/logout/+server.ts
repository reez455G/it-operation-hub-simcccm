import { redirect } from '@sveltejs/kit';
import { clearSessionToken } from '$lib/server/users';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies }) => {
  const sessionToken = cookies.get('auth');

  if (sessionToken) {
    await clearSessionToken(sessionToken);
  }

  cookies.delete('auth', { path: '/' });
  throw redirect(303, '/login');
};
