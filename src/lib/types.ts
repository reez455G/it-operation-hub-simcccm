// src/lib/types.ts
export interface User {
  email: string;
  hashedPassword: string;
  sessionToken?: string;
  displayName?: string;
  avatarUrl?: string;
  about?: string;
}
