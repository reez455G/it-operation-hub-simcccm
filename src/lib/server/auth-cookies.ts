import type { Cookies } from '@sveltejs/kit';

const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function shouldUseSecureCookies(): boolean {
  if (process.env.AUTH_COOKIE_SECURE) {
    return process.env.AUTH_COOKIE_SECURE === 'true';
  }

  return process.env.NODE_ENV === 'production';
}

function setAuthCookie(cookies: Cookies, sessionToken: string): void {
  cookies.set('auth', sessionToken, {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: shouldUseSecureCookies(),
    maxAge: SESSION_MAX_AGE
  });
}

export { setAuthCookie, shouldUseSecureCookies };
