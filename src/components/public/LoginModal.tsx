import React, { useMemo, useState } from 'react';
import { Cloud, Eye, EyeOff, Loader2, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { UserAccount, UserRole } from '../../types';
import { PandawaLogo } from '../common/BrandLogos';
import { ROLE_ACCESS_SUMMARY } from '../../utils/rbac';
import { auth, googleProvider } from '../../firebase/config';
import { resolveGoogleUser } from '../../firebase/sync';

interface LoginModalProps {
  users: UserAccount[];
  onClose: () => void;
  onSuccess: (user: UserAccount, mode?: 'cloud' | 'local') => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin_kepegawaian: 'Admin Kepegawaian',
  keuangan: 'Sub Bag Keuangan',
  pimpinan: 'Pimpinan (Kadis)',
};

function generateCaptcha() {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 7) + 1;
  return { a, b, answer: a + b };
}

export const LoginModal: React.FC<LoginModalProps> = ({ users, onClose, onSuccess }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('super_admin');
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('123');
  const [showPass, setShowPass] = useState(false);
  const [captcha, setCaptcha] = useState(() => generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState('');
  const [error, setError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  const defaultUserForRole = useMemo(
    () => users.find((u) => u.role === selectedRole && u.aktif),
    [users, selectedRole]
  );

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const account = await resolveGoogleUser(cred.user);
      if (!account) {
        await signOut(auth);
        setError(
          `Email ${cred.user.email || ''} belum didaftarkan di daftar akses PANDAWA. Hubungi Super Admin (Maryati) di menu Pengaturan → Manajemen Akun.`
        );
        return;
      }
      onSuccess(account, 'cloud');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Login Google dibatalkan.');
      } else if (msg.includes('popup-blocked')) {
        setError('Jendela login Google diblokir browser. Izinkan pop-up lalu ulangi.');
      } else {
        setError(msg.includes('dinonaktifkan') || msg.includes('terverifikasi') ? msg : 'Gagal masuk dengan Google. Silakan coba lagi.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    const match = users.find((u) => u.role === role && u.aktif);
    if (match) {
      setUsername(match.username);
      setPassword(match.password);
    }
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Nama pengguna dan kata sandi wajib diisi.');
      return;
    }

    if (Number(captchaInput.trim()) !== captcha.answer) {
      setError('Jawaban verifikasi keamanan (CAPTCHA) tidak sesuai. Silakan ulangi.');
      setCaptcha(generateCaptcha());
      setCaptchaInput('');
      return;
    }

    const found = users.find(
      (u) =>
        u.username.toLowerCase() === username.trim().toLowerCase() &&
        u.password === password &&
        u.role === selectedRole
    );

    if (!found) {
      setError('Kombinasi akun, kata sandi, atau peran tidak cocok.');
      return;
    }

    if (!found.aktif) {
      setError('Akun ini sedang dinonaktifkan oleh Super Admin.');
      return;
    }

    onSuccess(found, 'local');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
    >
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 bg-teal-900 text-white sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <PandawaLogo onDark className="w-9 h-9 shrink-0" />
            <div>
              <h2 id="login-dialog-title" className="text-sm font-bold leading-tight">
                Akses Ruang Kerja
              </h2>
              <p className="text-[11px] text-teal-100">PANDAWA · DinkesP2KB Kabupaten Kupang</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Tutup dialog login"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 transition-colors disabled:opacity-60"
          >
            {googleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
            {googleLoading ? 'Memverifikasi akun Google...' : 'Masuk dengan Akun Google'}
          </button>

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-slate-200" />
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Atau Mode Demo Lokal
            </span>
            <div className="flex-1 border-t border-slate-200" />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Pilih Peran Akses</p>
            <div className="grid grid-cols-2 gap-2">
              {(['super_admin', 'admin_kepegawaian', 'keuangan', 'pimpinan'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleRoleSwitch(role)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    selectedRole === role
                      ? 'bg-teal-50 border-teal-700 text-teal-900 font-semibold'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ROLE_LABELS[role]}
                </button>
              ))}
            </div>
            {defaultUserForRole && (
              <div className="mt-2 space-y-1 text-[11px] text-slate-500">
                <p>
                  Akun demo: <strong className="text-slate-800">{defaultUserForRole.nama}</strong> ·{' '}
                  <span className="font-mono text-slate-700">{defaultUserForRole.username}</span> · sandi:{' '}
                  <span className="font-mono text-slate-700">{defaultUserForRole.password}</span>
                </p>
                <p className="text-teal-800 font-medium leading-snug">
                  {ROLE_ACCESS_SUMMARY[selectedRole]}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Pengguna
              </label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-3.5 py-2 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="login-captcha" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  Verifikasi Keamanan (CAPTCHA)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCaptcha(generateCaptcha());
                    setCaptchaInput('');
                  }}
                  className="text-slate-500 hover:text-teal-700 p-1"
                  aria-label="Muat ulang soal CAPTCHA"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 font-mono text-sm font-bold text-teal-900 tracking-wider select-none tabular-nums">
                  {captcha.a} + {captcha.b} = ?
                </div>
                <input
                  id="login-captcha"
                  type="number"
                  inputMode="numeric"
                  placeholder="Hasil"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
          >
            <Lock className="w-4 h-4" />
            Masuk Ruang Kerja
          </button>
        </form>
      </div>
    </div>
  );
};
