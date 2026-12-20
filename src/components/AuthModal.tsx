import { Check, Copy, Globe, Lock, Mail, RefreshCw, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { useAuth } from '../contexts/AuthContext';
import {
  FirebaseAuthDiagnostic,
  firebasePublicInfo,
  runFirebaseAuthDiagnostic,
} from '../firebase';
import { checkNicknameAvailability } from '../services/firebaseProfileService';
import { validateNickname } from '../utils/nickname';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated?: (preferredUsername?: string) => void;
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, authError, authErrorCode, clearAuthError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagnostic, setDiagnostic] = useState<FirebaseAuthDiagnostic | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const loadDiagnostic = useCallback(async () => {
    setDiagLoading(true);
    try {
      const res = await runFirebaseAuthDiagnostic();
      setDiagnostic(res);
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authErrorCode === 'auth/unauthorized-domain' || authErrorCode === 'auth/operation-not-allowed') {
      setShowDiagnostics(true);
    }
  }, [authErrorCode]);

  useEffect(() => {
    if (showDiagnostics && !diagnostic && !diagLoading) {
      void loadDiagnostic();
    }
  }, [showDiagnostics, diagnostic, diagLoading, loadDiagnostic]);

  const handleCopyHost = async (host: string) => {
    try {
      await navigator.clipboard.writeText(host);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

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
      const check = validateNickname(username);
      if (!check.valid) {
        setLocalError(check.error || 'Invalid racing nickname.');
        return;
      }
      setBusy(true);
      try {
        const avail = await checkNicknameAvailability(check.normalized);
        if (!avail.available) {
          setLocalError(avail.error || 'That racing nickname is already taken.');
          setBusy(false);
          return;
        }
        await registerWithEmail(check.normalized, email, password);
        onAuthenticated?.(check.normalized);
        onClose();
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await loginWithEmail(email, password);
      onAuthenticated?.();
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const displayError = localError || authError;
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  return (
    <div className="fixed inset-0 z-50 bg-[#090B10]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-[#121620] border border-white/12 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden my-auto">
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
                <span className="text-xs font-medium text-slate-300">Public Racing Nickname</span>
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
                <span className="block text-[10px] text-slate-400">
                  Unique name visible to racers. Your email stays private.
                </span>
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
              <div className="p-3 rounded-lg bg-red-500/12 border border-red-500/35 text-xs text-red-200 leading-relaxed">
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

          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setShowDiagnostics((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                Firebase Domain & Project Check
              </span>
              <span>{showDiagnostics ? 'Hide' : 'Inspect'}</span>
            </button>

            {showDiagnostics && (
              <div className="mt-3 p-3 rounded-xl bg-[#0B0D11] border border-white/10 text-[11px] space-y-2 text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Active Hostname</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <code className="text-amber-300 truncate max-w-[205px]" title={currentHost}>
                      {currentHost || 'unknown'}
                    </code>
                    {currentHost && (
                      <button
                        type="button"
                        onClick={() => void handleCopyHost(currentHost)}
                        aria-label="Copy active hostname"
                        className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedHost ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Firebase Project</span>
                  <code className="text-white truncate">{firebasePublicInfo.projectId}</code>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Auth Domain</span>
                  <code className="text-slate-200 truncate">{firebasePublicInfo.authDomain}</code>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                  <span className="text-slate-400">Domain Authorization</span>
                  <div className="flex items-center gap-2">
                    {diagLoading ? (
                      <span className="text-slate-400">Checking...</span>
                    ) : diagnostic?.isDomainAuthorized === true ? (
                      <span className="text-emerald-400 font-semibold">Authorized</span>
                    ) : diagnostic?.isDomainAuthorized === false ? (
                      <span className="text-red-400 font-semibold">Not Authorized</span>
                    ) : (
                      <span className="text-amber-300">Unavailable</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadDiagnostic()}
                      disabled={diagLoading}
                      aria-label="Refresh Firebase domain check"
                      className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${diagLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {diagnostic?.authorizedDomains && diagnostic.authorizedDomains.length > 0 && (
                  <div className="pt-1 border-t border-white/8 space-y-1">
                    <p className="text-slate-400">Authorized domains on {diagnostic.projectId}:</p>
                    <ul className="space-y-0.5 max-h-24 overflow-y-auto text-[10px] font-mono text-slate-300">
                      {diagnostic.authorizedDomains.map((d) => (
                        <li key={d} className="truncate">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {diagnostic?.lookupError && (
                  <p className="text-red-300 text-[10px]">Lookup note: {diagnostic.lookupError}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
