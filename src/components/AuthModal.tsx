import { Lock, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { useAuth } from '../contexts/AuthContext';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated?: (preferredUsername?: string) => void;
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, authError, clearAuthError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogle = async () => {
    soundEngine.playUiClick(740);
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      await loginWithGoogle();
      onAuthenticated?.();
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    soundEngine.playUiClick(720);
    setLocalError(null);
    clearAuthError();

    if (mode === 'register') {
      const cleanUser = username.replace(/[^a-zA-Z0-9_\- ]/g, '').trim();
      if (cleanUser.length < 3 || cleanUser.length > 24) {
        setLocalError('Username must be 3–24 letters, numbers, spaces, hyphens, or underscores.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        onAuthenticated?.();
      } else {
        const cleanUser = username.replace(/[^a-zA-Z0-9_\- ]/g, '').trim();
        await registerWithEmail(cleanUser, email, password);
        onAuthenticated?.(cleanUser);
      }
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="fixed inset-0 z-50 bg-[#090B10]/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#121620] border border-white/12 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-amber-400 tracking-wide">STREET KINGS 2 · ONLINE</p>
            <h2 className="font-display text-2xl font-extrabold text-white">
              {mode === 'login' ? 'Driver Sign In' : 'Create Racer Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sign In"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Google Sign-In */}
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <div className="h-px flex-1 bg-white/10" />
            <span>OR USE EMAIL</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Racer Username</span>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. MidnightDrift"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Email Address</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="racer@streetkings.io"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Password</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </label>

            {displayError && (
              <div className="p-3 rounded-lg bg-red-500/12 border border-red-500/35 text-xs text-red-300">
                {displayError}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="text-center text-xs text-slate-400 pt-1">
            {mode === 'login' ? (
              <>
                New to online circuits?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalError(null);
                  }}
                  className="text-amber-400 font-semibold hover:underline cursor-pointer"
                >
                  Create an Account
                </button>
              </>
            ) : (
              <>
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                  }}
                  className="text-amber-400 font-semibold hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
