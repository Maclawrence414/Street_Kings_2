export const NICKNAME_MIN_LENGTH = 3;
export const NICKNAME_MAX_LENGTH = 24;
export const NICKNAME_PATTERN = /^[a-zA-Z0-9_\- ]+$/;
export const NICKNAME_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours between nickname changes

// Normalized profanity / slurs / offensive substrings
const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'motherfucker',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'whore',
  'slut',
  'rape',
  'rapist',
  'nazi',
  'hitler',
  'kkk',
  'penis',
  'pussy',
  'cock',
  'porn',
  'pedophile',
  'pedo',
  'kys',
  'kill yourself',
];

// Reserved names to block staff/system impersonation
const RESERVED_EXACT = new Set([
  'admin',
  'administrator',
  'moderator',
  'mod',
  'staff',
  'support',
  'system',
  'official',
  'developer',
  'dev',
  'owner',
  'streetkings',
  'street kings',
  'streetkings2',
  'street kings 2',
  'streetking2',
  'street king 2',
  'root',
  'gm',
  'gamemaster',
]);

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

export function normalizeNicknameForCheck(raw: string): string {
  const lowered = raw.toLowerCase();
  let out = '';
  for (const ch of lowered) {
    out += LEET_MAP[ch] ?? ch;
  }
  return out.replace(/[_\-\s]+/g, ' ').trim();
}

export function sanitizeNicknameInput(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function nicknameToReservationId(nickname: string): string {
  return sanitizeNicknameInput(nickname).toLowerCase().replace(/\s+/g, '_');
}

export interface NicknameValidationResult {
  valid: boolean;
  normalized: string;
  key: string;
  error?: string;
}

export function validateNickname(raw: string): NicknameValidationResult {
  const trimmed = sanitizeNicknameInput(raw);
  const key = trimmed.toLowerCase();

  if (trimmed.length < NICKNAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: `Nickname must be at least ${NICKNAME_MIN_LENGTH} characters.`,
    };
  }
  if (trimmed.length > NICKNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: `Nickname must be ${NICKNAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (!NICKNAME_PATTERN.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: 'Use only letters, numbers, spaces, hyphens (-), or underscores (_).',
    };
  }
  if (!/[a-zA-Z0-9]/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: 'Nickname must contain at least one letter or number.',
    };
  }

  const checkNorm = normalizeNicknameForCheck(trimmed);
  const checkCompact = checkNorm.replace(/\s+/g, '');

  if (RESERVED_EXACT.has(checkNorm) || RESERVED_EXACT.has(checkCompact)) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: 'That nickname is reserved. Choose another racing name.',
    };
  }

  if (/^(admin|mod|staff|official)[\s_\-0-9]*$/i.test(checkNorm)) {
    return {
      valid: false,
      normalized: trimmed,
      key,
      error: 'Nicknames cannot impersonate staff or officials.',
    };
  }

  for (const term of BLOCKED_TERMS) {
    const tCompact = term.replace(/\s+/g, '');
    if (checkNorm.includes(term) || checkCompact.includes(tCompact)) {
      return {
        valid: false,
        normalized: trimmed,
        key,
        error: 'Please choose an appropriate racing nickname.',
      };
    }
  }

  return { valid: true, normalized: trimmed, key };
}

export function getNicknameCooldownRemainingMs(lastChangedAtMs?: number | null): number {
  if (!lastChangedAtMs || !Number.isFinite(lastChangedAtMs)) return 0;
  const elapsed = Date.now() - lastChangedAtMs;
  return Math.max(0, NICKNAME_COOLDOWN_MS - elapsed);
}

export function formatCooldownRemaining(ms: number): string {
  if (ms <= 0) return 'Available now';
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  }
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
