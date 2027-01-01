import { UserAccount } from '../types';

export interface LoginAuthResult {
  ok: boolean;
  user?: UserAccount;
  error?: string;
}

export function authenticateUser(
  users: UserAccount[],
  username: string,
  password: string
): LoginAuthResult {
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername || !password.trim()) {
    return {
      ok: false,
      error: 'Nama pengguna dan kata sandi wajib diisi.',
    };
  }

  const found = users.find(
    (u) =>
      u.username.trim().toLowerCase() === cleanUsername &&
      u.password === password
  );

  if (!found) {
    return {
      ok: false,
      error: 'Nama pengguna atau kata sandi tidak cocok.',
    };
  }

  if (!found.aktif) {
    return {
      ok: false,
      error: 'Akun ini sedang dinonaktifkan oleh Super Admin.',
    };
  }

  return { ok: true, user: found };
}
