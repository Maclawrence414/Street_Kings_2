import { Check, Clock, Loader2, ShieldAlert, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { checkNicknameAvailability, claimOrChangeNickname } from '../services/firebaseProfileService';
import {
  formatCooldownRemaining,
  getNicknameCooldownRemainingMs,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  validateNickname,
} from '../utils/nickname';

interface NicknameModalProps {
  currentNickname: string;
  lastNicknameChangeAt?: number;
  uid?: string;
  isInitialSetup?: boolean;
  onSuccess: (nextNickname: string, lastChangedAtMs: number) => void;
  onClose: () => void;
}

export function NicknameModal({
  currentNickname,
  lastNicknameChangeAt,
  uid,
  isInitialSetup = false,
  onSuccess,
  onClose,
}: NicknameModalProps) {
  const [value, setValue] = useState(isInitialSetup ? '' : currentNickname);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cooldownMs = isInitialSetup ? 0 : getNicknameCooldownRemainingMs(lastNicknameChangeAt);
  const onCooldown = cooldownMs > 0;

  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setAvailable(null);
      setStatusError(null);
      setChecking(false);
      return;
    }

    const localCheck = validateNickname(trimmed);
    if (!localCheck.valid) {
      setAvailable(false);
      setStatusError(localCheck.error || 'Invalid nickname.');
      setChecking(false);
      return;
    }

    if (!isInitialSetup && trimmed.toLowerCase() === currentNickname.toLowerCase()) {
      setAvailable(null);
      setStatusError(null);
      setChecking(false);
      return;
    }

    if (!uid) {
      setAvailable(true);
      setStatusError(null);
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    setStatusError(null);

    const timer = window.setTimeout(() => {
      void checkNicknameAvailability(trimmed, uid).then((res) => {
        if (cancelled) return;
        setChecking(false);
        setAvailable(res.available);
        setStatusError(res.available ? null : res.error || 'Nickname unavailable.');
      });
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, uid, currentNickname, isInitialSetup]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (onCooldown || saving) return;

    const localCheck = validateNickname(value);
    if (!localCheck.valid) {
      setStatusError(localCheck.error || 'Invalid nickname.');
      return;
    }

    setSaving(true);
    setStatusError(null);
    soundEngine.playUiClick(760);

    try {
      if (uid) {
        const res = await claimOrChangeNickname({
          uid,
          newNickname: localCheck.normalized,
          currentNickname,
          isInitialSetup,
        });
        onSuccess(res.nickname, res.lastNicknameChangeAt);
      } else {
        onSuccess(localCheck.normalized, Date.now());
      }
      onClose();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to save nickname.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090B10]/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#121620] border border-white/12 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-amber-400 tracking-wide">
              {isInitialSetup ? 'ONLINE IDENTITY' : 'PROFILE IDENTITY'}
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white">
              {isInitialSetup ? 'Choose Your Racing Nickname' : 'Change Racing Nickname'}
            </h2>
          </div>
          {!isInitialSetup && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close nickname dialog"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            Your unique racing nickname is shown on leaderboards, multiplayer lobbies, and above your car during races. Your account email always stays private.
          </p>

          {onCooldown && (
            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-200 flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                You recently updated your nickname. Next change available in{' '}
                <strong className="font-mono-tabular">{formatCooldownRemaining(cooldownMs)}</strong>.
              </span>
            </div>
          )}

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Racing Nickname</span>
              <span className="font-mono-tabular text-slate-400">
                {value.trim().length} / {NICKNAME_MAX_LENGTH}
              </span>
            </div>
            <input
              type="text"
              autoFocus
              disabled={onCooldown || saving}
              minLength={NICKNAME_MIN_LENGTH}
              maxLength={NICKNAME_MAX_LENGTH}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="e.g. MidnightApex"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-500 disabled:opacity-60"
            />
          </label>

          <div className="min-h-[20px] text-xs">
            {checking && (
              <div className="flex items-center gap-1.5 text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking availability...</span>
              </div>
            )}
            {!checking && available === true && (
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <Check className="w-3.5 h-3.5" />
                <span>Nickname is available!</span>
              </div>
            )}
            {!checking && statusError && (
              <div className="flex items-center gap-1.5 text-red-300">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{statusError}</span>
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-400 leading-relaxed">
            Rules: {NICKNAME_MIN_LENGTH}–{NICKNAME_MAX_LENGTH} characters · letters, numbers, spaces, hyphens, or underscores · 24-hour cooldown between changes.
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            {!isInitialSetup && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={onCooldown || saving || checking || available === false || !value.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-xs cursor-pointer transition-colors"
            >
              {saving ? 'Saving...' : isInitialSetup ? 'Claim Nickname' : 'Save Nickname'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
