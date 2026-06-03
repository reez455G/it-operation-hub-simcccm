// src/hooks.server.ts
import type { Handle, HandleServerError } from '@sveltejs/kit';
import { startClosinganSnapshotScheduler } from '$lib/server/closingan';
import { findUserBySessionToken } from '$lib/server/users';

startClosinganSnapshotScheduler();

const publicRoutes = new Set(['/login', '/register']);

export const handle: Handle = async ({ event, resolve }) => {
  const sessionToken = event.cookies.get('auth');
  const { pathname } = event.url;
  const isPublicRoute = publicRoutes.has(pathname) || pathname.startsWith('/favicon');

  const user = sessionToken ? await findUserBySessionToken(sessionToken) : undefined;

  if (!user && !isPublicRoute) {
    event.cookies.delete('auth', { path: '/' });
    return new Response(null, {
      status: 303,
      headers: {
        location: '/login'
      }
    });
  }

  if (user && publicRoutes.has(pathname)) {
    return new Response(null, {
      status: 303,
      headers: {
        location: '/'
      }
    });
  }

  return resolve(event);
};

export const handleError: HandleServerError = ({ error, event }) => {
  console.error('Unhandled server error', {
    path: event.url.pathname,
    error
  });

  return {
    message: 'Internal server error'
  };
};
