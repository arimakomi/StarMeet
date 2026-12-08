import { useEffect, useState } from 'react';
import { Lock, LogIn, UserPlus, X } from 'lucide-react';
import { deriveBrandPalette } from '../lib/colorUtils';
import type { StarMeetConfig } from '../lib/types';

interface PortalAuthModalProps {
  isOpen: boolean;
  initialMode: 'login' | 'register';
  needsFirstAdmin: boolean;
  config: StarMeetConfig;
  onClose: () => void;
  onRegister: (input: { fullName: string; email: string; password: string }) => Promise<string | null>;
  onLogin: (input: { email: string; password: string }) => Promise<string | null>;
}

export function PortalAuthModal({
  isOpen,
  initialMode,
  needsFirstAdmin,
  config,
  onClose,
  onRegister,
  onLogin,
}: PortalAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(needsFirstAdmin ? 'register' : initialMode);
      setError(null);
      setPassword('');
    }
  }, [isOpen, initialMode, needsFirstAdmin]);

  if (!isOpen) return null;

  const palette = deriveBrandPalette(config.primaryColor);
  const displayBrandName = config.appName.trim() || 'StarMeet';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const errMsg =
        mode === 'register'
          ? await onRegister({ fullName, email, password })
          : await onLogin({ email, password });
      if (errMsg) {
        setError(errMsg);
      } else {
        setFullName('');
        setEmail('');
        setPassword('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-testid="portal-auth-modal"
    >
      <div className="nb-card rounded-xl w-full max-w-md bg-white overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#FFE600] border-b-2 border-[#111111] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-neutral-950 shrink-0" aria-hidden="true" />
            <h2 id="auth-modal-title" className="text-base font-extrabold text-neutral-950 truncate">
              {mode === 'register' ? `ثبت‌نام در ${displayBrandName}` : `ورود به ${displayBrandName}`}
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره احراز هویت"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border-2 border-[#111111] bg-white hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-neutral-950" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Segmented Switch */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              data-testid="auth-tab-login"
              className={`nb-btn py-2.5 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                mode === 'login' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-950'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              ورود به حساب
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              data-testid="auth-tab-register"
              className={`nb-btn py-2.5 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                mode === 'register' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-950'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              ثبت‌نام جدید
            </button>
          </div>

          {needsFirstAdmin && mode === 'register' && (
            <div className="p-3.5 bg-[#A7F3D0] border-2 border-[#111111] rounded-lg text-xs font-bold text-neutral-950 leading-relaxed">
              اولین حسابی که ثبت‌نام می‌کنید به صورت خودکار مدیر کل (Admin) دیتابیس محلی می‌شود و دسترسی کامل به پنل دارد.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-extrabold text-neutral-900 mb-1.5"
                >
                  نام و نام خانوادگی
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثلاً آرتین رضایی"
                  className="nb-input w-full px-3.5 py-2.5 rounded-lg text-sm text-neutral-950"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-extrabold text-neutral-900 mb-1.5"
              >
                ایمیل
              </label>
              <input
                id="auth-email"
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="nb-input w-full px-3.5 py-2.5 rounded-lg text-sm font-mono text-neutral-950"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-extrabold text-neutral-900 mb-1.5"
              >
                رمز عبور
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۶ کاراکتر"
                className="nb-input w-full px-3.5 py-2.5 rounded-lg text-sm font-mono text-neutral-950"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 bg-[#FCA5A5] border-2 border-[#111111] rounded-lg text-xs font-bold text-neutral-950"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="auth-submit-btn"
              className="nb-btn w-full py-3 px-4 rounded-lg text-sm font-extrabold cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
            >
              {submitting
                ? 'در حال بررسی...'
                : mode === 'register'
                  ? 'ثبت‌نام و ورود به پنل'
                  : 'ورود به پنل'}
            </button>
          </form>

          <p className="text-[11px] text-neutral-600 leading-relaxed text-center">
            اطلاعات کاربری با رمزنگاری امن و به صورت ۱۰۰٪ محلی ذخیره می‌شوند و نشست کاربری در حافظه امن نگهداری می‌شود.
          </p>
        </div>
      </div>
    </div>
  );
}
