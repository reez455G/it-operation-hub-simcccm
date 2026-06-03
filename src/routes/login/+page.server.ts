// src/routes/login/+page.server.ts
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { fail, redirect } from '@sveltejs/kit';
import { setAuthCookie } from '$lib/server/auth-cookies';
import { findUserByEmail, updateUser } from '$lib/server/users';
import type { Actions } from './$types';

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const formData = await request.formData();
    const email = formData.get('email')?.toString().trim() ?? '';
    const password = formData.get('password')?.toString() ?? '';

    if (!email || !password) {
      return fail(400, { email, message: 'Email dan password wajib diisi.' });
    }

    const user = await findUserByEmail(email);

    if (!user || !(await bcrypt.compare(password, user.hashedPassword))) {
      return fail(400, { email, message: 'Email atau password salah.' });
    }

    const sessionToken = randomBytes(32).toString('hex');
    await updateUser({ ...user, sessionToken });

    setAuthCookie(cookies, sessionToken);

    throw redirect(303, '/');
  }
};
