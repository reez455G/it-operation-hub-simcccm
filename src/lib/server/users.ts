import { getDatabase } from './db';
import type { User } from '$lib/types';

interface UserRow {
  email: string;
  hashed_password: string;
  session_token: string | null;
  display_name: string | null;
  avatar_url: string | null;
  about: string | null;
}

const userColumns = 'email, hashed_password, session_token, display_name, avatar_url, about';

function mapUser(row: UserRow): User {
  return {
    email: row.email,
    hashedPassword: row.hashed_password,
    sessionToken: row.session_token ?? undefined,
    displayName: row.display_name ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    about: row.about ?? undefined
  };
}

export async function getUsers(): Promise<User[]> {
  const rows = getDatabase().prepare(`SELECT ${userColumns} FROM users ORDER BY email`).all() as unknown as UserRow[];
  return rows.map(mapUser);
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  const row = getDatabase()
    .prepare(`SELECT ${userColumns} FROM users WHERE lower(email) = lower(?)`)
    .get(email) as UserRow | undefined;

  return row ? mapUser(row) : undefined;
}

export async function findUserBySessionToken(sessionToken: string): Promise<User | undefined> {
  const row = getDatabase()
    .prepare(`SELECT ${userColumns} FROM users WHERE session_token = ?`)
    .get(sessionToken) as UserRow | undefined;

  return row ? mapUser(row) : undefined;
}

export async function addUser(user: User): Promise<void> {
  getDatabase()
    .prepare(`
      INSERT INTO users (email, hashed_password, session_token, display_name, avatar_url, about)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      user.email.toLowerCase(),
      user.hashedPassword,
      user.sessionToken ?? null,
      user.displayName ?? null,
      user.avatarUrl ?? null,
      user.about ?? null
    );
}

export async function updateUser(updatedUser: User): Promise<void> {
  const result = getDatabase()
    .prepare('UPDATE users SET hashed_password = ?, session_token = ?, updated_at = CURRENT_TIMESTAMP WHERE lower(email) = lower(?)')
    .run(updatedUser.hashedPassword, updatedUser.sessionToken ?? null, updatedUser.email);

  if (result.changes === 0) {
    throw new Error('User not found');
  }
}

export async function updateUserProfile(input: {
  email: string;
  displayName: string;
  avatarUrl: string;
  about: string;
}): Promise<void> {
  const result = getDatabase()
    .prepare(`
      UPDATE users
      SET display_name = ?, avatar_url = ?, about = ?, updated_at = CURRENT_TIMESTAMP
      WHERE lower(email) = lower(?)
    `)
    .run(input.displayName || null, input.avatarUrl || null, input.about || null, input.email);

  if (result.changes === 0) {
    throw new Error('User not found');
  }
}

export async function clearSessionToken(sessionToken: string): Promise<void> {
  getDatabase().prepare('UPDATE users SET session_token = NULL, updated_at = CURRENT_TIMESTAMP WHERE session_token = ?').run(sessionToken);
}
