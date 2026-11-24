import crypto from 'node:crypto';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface VerifiedTelegramInitData {
  ok: true;
  user: TelegramWebAppUser;
  authDate: number;
  queryId?: string;
}

export interface InvalidTelegramInitData {
  ok: false;
  error: string;
}

/**
 * Verifies Telegram Mini App initData per Telegram's documented HMAC-SHA256 algorithm:
 * secret_key = HMAC_SHA256("WebAppData", bot_token)
 * calculated_hash = HMAC_SHA256(secret_key, data_check_string)
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  options?: { maxAgeSeconds?: number; nowSeconds?: number }
): VerifiedTelegramInitData | InvalidTelegramInitData {
  if (!initData || typeof initData !== 'string') {
    return { ok: false, error: 'Missing Telegram initData.' };
  }
  if (!botToken || typeof botToken !== 'string') {
    return { ok: false, error: 'Telegram bot token is not configured on the server.' };
  }

  const params = new URLSearchParams(initData);
  const providedHash = params.get('hash');
  if (!providedHash || !/^[0-9a-f]{64}$/i.test(providedHash)) {
    return { ok: false, error: 'Invalid or missing Telegram authentication hash.' };
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const providedBuf = Buffer.from(providedHash.toLowerCase(), 'hex');
  const computedBuf = Buffer.from(computedHash.toLowerCase(), 'hex');
  if (
    providedBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, computedBuf)
  ) {
    return { ok: false, error: 'Telegram authentication signature mismatch.' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'Missing or invalid Telegram auth_date.' };
  }

  const maxAge = options?.maxAgeSeconds ?? 86400; // 24h default
  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (nowSec - authDate > maxAge) {
    return { ok: false, error: 'Telegram authentication data has expired.' };
  }
  if (authDate - nowSec > 300) {
    return { ok: false, error: 'Telegram auth_date is unexpectedly in the future.' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'Telegram initData does not contain user payload.' };
  }

  try {
    const parsed = JSON.parse(userRaw) as Partial<TelegramWebAppUser>;
    if (typeof parsed.id !== 'number' || !parsed.first_name) {
      return { ok: false, error: 'Invalid Telegram user payload.' };
    }
    return {
      ok: true,
      user: {
        id: parsed.id,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        username: parsed.username,
        language_code: parsed.language_code,
        is_premium: parsed.is_premium,
      },
      authDate,
      queryId: params.get('query_id') ?? undefined,
    };
  } catch {
    return { ok: false, error: 'Unable to parse Telegram user JSON.' };
  }
}

/**
 * Helper to generate signed Telegram initData (used in automated security tests).
 */
export function createSignedTelegramInitData(
  user: TelegramWebAppUser,
  botToken: string,
  authDateSeconds = Math.floor(Date.now() / 1000)
): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDateSeconds));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(user));

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    pairs.push(`${key}=${value}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}
