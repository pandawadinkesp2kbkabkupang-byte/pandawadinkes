import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { UserAccount } from '../../types';
import { PandawaLogo } from '../common/BrandLogos';
import { authenticateUser } from '../../utils/auth';

interface LoginModalProps {
  users: UserAccount[];
  onClose: () => void;
  onSuccess: (user: UserAccount) => void;
}

function generateCaptcha() {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 7) + 1;
  return { a, b, answer: a + b };
}

export const LoginModal: React.FC<LoginModalProps> = ({ users, onClose, onSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [captcha, setCaptcha] = useState(() => generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState('');
  const [error, setError] = useState('');

  const handleRefreshCaptcha = () => {
    setCaptcha(generateCaptcha());
    setCaptchaInput('');
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Nama pengguna dan kata sandi wajib diisi.');
      return;
    }

    if (Number(captchaInput.trim()) !== captcha.answer || captchaInput.trim() === '') {
      setError('Jawaban verifikasi keamanan (CAPTCHA) tidak sesuai. Silakan ulangi.');
      setCaptcha(generateCaptcha());
      setCaptchaInput('');
      return;
    }

    const auth = authenticateUser(users, username, password);
    if (!auth.ok || !auth.user) {
      setError(auth.error || 'Nama pengguna atau kata sandi tidak cocok.');
      return;
    }

    onSuccess(auth.user);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030b1a]/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
    >
      <div className="relative w-full max-w-[420px] dashboard-enter">
        {/* Ambient outer soft toska-navy halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-[28px] bg-gradient-to-br from-teal-400/25 via-cyan-500/10 to-indigo-950/35 blur-2xl"
        />

        <div className="relative login-glass-surface rounded-3xl overflow-hidden max-h-[92vh] overflow-y-auto">
          {/* Subtle top specular glass rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-teal-200/70 to-transparent"
          />

          {/* Close action */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-teal-100/80 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/70 transition-colors"
            aria-label="Tutup dialog login"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header with centered PANDAWA logo directly above the form */}
          <div className="px-7 pt-8 pb-5 text-center border-b border-white/10">
            <div className="relative mx-auto w-20 h-20 flex items-center justify-center mb-3">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-radial from-teal-300/30 via-teal-500/10 to-transparent blur-md"
              />
              <PandawaLogo onDark className="relative w-16 h-16" />
            </div>

            <h2
              id="login-dialog-title"
              className="text-xl font-bold tracking-tight text-white headline-balance"
            >
              Portal Login PANDAWA
            </h2>
            <p className="mt-1 text-xs text-teal-100/75 tracking-wide">
              DinkesP2KB Kabupaten Kupang
            </p>
          </div>

          <form onSubmit={handleSubmit} className="px-7 pt-6 pb-7 space-y-4">
            {/* Username */}
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-teal-50/90 tracking-wide mb-1.5"
              >
                Nama Pengguna
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none w-4 h-4 text-teal-200/65 absolute left-3.5 top-1/2 -translate-y-1/2"
                />
                <input
                  id="login-username"
                  type="text"
                  placeholder="Masukkan username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  className="login-glass-field w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 rounded-xl"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-teal-50/90 tracking-wide mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <KeyRound
                  aria-hidden="true"
                  className="pointer-events-none w-4 h-4 text-teal-200/65 absolute left-3.5 top-1/2 -translate-y-1/2"
                />
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="login-glass-field w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-slate-400 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-teal-100/70 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/70 transition-colors"
                  aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Security CAPTCHA */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-captcha"
                  className="flex items-center gap-1.5 text-xs font-semibold text-teal-50/90 tracking-wide"
                >
                  <ShieldCheck aria-hidden="true" className="w-4 h-4 text-teal-300" />
                  Verifikasi Keamanan (CAPTCHA)
                </label>
                <button
                  type="button"
                  onClick={handleRefreshCaptcha}
                  className="flex items-center gap-1 text-[11px] font-medium text-teal-200/80 hover:text-white px-2 py-1 rounded-lg hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/70 transition-colors"
                  aria-label="Muat ulang soal CAPTCHA"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Ganti
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <div
                  className="shrink-0 min-h-[44px] px-4 flex items-center justify-center rounded-xl bg-gradient-to-br from-teal-400/20 to-slate-900/60 border border-teal-300/30 font-mono text-sm font-bold text-teal-100 tracking-wider select-none tabular-nums"
                  aria-live="polite"
                >
                  {captcha.a} + {captcha.b} = ?
                </div>
                <input
                  id="login-captcha"
                  type="number"
                  inputMode="numeric"
                  placeholder="Hasil"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  className="login-glass-field flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 rounded-xl font-mono tabular-nums"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs font-medium text-rose-100 bg-rose-500/20 border border-rose-400/35 rounded-xl px-3.5 py-2.5 backdrop-blur-xs"
              >
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="mt-2 w-full min-h-[46px] flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-teal-400 via-teal-300 to-cyan-300 text-slate-950 text-sm font-bold tracking-wide shadow-[0_10px_28px_-6px_rgba(45,212,191,0.55)] hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 transition-all duration-150"
            >
              <Lock className="w-4 h-4" />
              Login
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
