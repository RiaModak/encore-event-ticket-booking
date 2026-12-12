import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api, ApiClientError } from '../api/client.ts';
import type { AdminStatus, User } from '../types.ts';

export type AuthMode = 'login' | 'register' | 'claim-admin';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: AuthMode;
  adminStatus: AdminStatus;
  onClose: () => void;
  onSuccess: (auth: { token: string; user: User }, mode: AuthMode) => void;
}

export function AuthModal({
  isOpen,
  initialMode,
  adminStatus,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canClaimAdmin = !adminStatus.isClaimed && !adminStatus.usesEnvOverride;

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode === 'claim-admin' && !canClaimAdmin ? 'login' : initialMode);
      setError(null);
      setPassword('');
    }
  }, [isOpen, initialMode, canClaimAdmin]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        onSuccess(res, 'login');
      } else if (mode === 'register') {
        const res = await api.register({ name, email, password });
        onSuccess(res, 'register');
      } else {
        const res = await api.claimAdmin({ name, email, password });
        onSuccess(res, 'claim-admin');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-white/[0.1] bg-[#17171E] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="auth-modal-title" className="font-display text-2xl font-semibold text-[#F5F2EB]">
              {mode === 'login'
                ? 'Sign In to Encore'
                : mode === 'register'
                  ? 'Create Patron Account'
                  : 'Claim Box Office Admin'}
            </h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              {mode === 'login'
                ? 'Access your bookings or manage box-office productions.'
                : mode === 'register'
                  ? 'Register to reserve seats and manage your tickets.'
                  : 'Set up the initial administrator account. This locks once claimed.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-white/[0.06] hover:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 flex items-center gap-1 rounded-lg bg-[#0E0E12] p-1 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'login'
                ? 'bg-[#20202A] text-[#F5F2EB]'
                : 'text-[#9CA3AF] hover:text-[#F5F2EB]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-[#20202A] text-[#F5F2EB]'
                : 'text-[#9CA3AF] hover:text-[#F5F2EB]'
            }`}
          >
            Register
          </button>
          {canClaimAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('claim-admin');
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'claim-admin'
                  ? 'bg-[#D4A853] text-[#0E0E12]'
                  : 'text-[#D4A853] hover:bg-white/[0.04]'
              }`}
            >
              Claim Admin
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode !== 'login' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={mode === 'claim-admin' ? 'Stage Director' : 'Clara Vance'}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#9CA3AF]/50 focus:border-[#D4A853] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === 'claim-admin' ? 'director@encore.box' : 'clara@example.com'}
              className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#9CA3AF]/50 focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#9CA3AF]/50 focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
          >
            {submitting
              ? 'Processing...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Claim Box Office Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
