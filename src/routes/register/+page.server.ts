// src/routes/register/+page.server.ts
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { fail, redirect } from '@sveltejs/kit';
import { setAuthCookie } from '$lib/server/auth-cookies';
import { addUser, findUserByEmail } from '$lib/server/users';
import type { Actions } from './$types';

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const formData = await request.formData();
    const email = formData.get('email')?.toString().trim().toLowerCase() ?? '';
    const password = formData.get('password')?.toString() ?? '';

    if (!email || !password) {
      return fail(400, { email, message: 'Email dan password wajib diisi.' });
    }

    if (password.length < 8) {
      return fail(400, { email, message: 'Password minimal 8 karakter.' });
    }

    if (await findUserByEmail(email)) {
      return fail(400, { email, message: 'Email sudah terdaftar.' });
    }

    const sessionToken = randomBytes(32).toString('hex');
    const hashedPassword = await bcrypt.hash(password, 12);

    await addUser({ email, hashedPassword, sessionToken });

    setAuthCookie(cookies, sessionToken);

    throw redirect(303, '/');
  }
};
