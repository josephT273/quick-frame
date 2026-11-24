import { getTelegramWebApp } from './telegram/webapp.ts';

const SESSION_STORAGE_KEY = 'selam_frame_session_key';

let inMemoryFirebaseToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryFirebaseToken = token;
}

export function getOrCreateSessionKey(): string {
  if (typeof window === 'undefined') return 'server_session_default';
  try {
    let key = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!key || key.length < 16) {
      const arr = new Uint8Array(16);
      window.crypto.getRandomValues(arr);
      key = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, key);
    }
    return key;
  } catch {
    return 'fallback_session_key_001';
  }
}

export function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Session-Key': getOrCreateSessionKey(),
    ...extra,
  };
  if (inMemoryFirebaseToken) {
    headers['Authorization'] = `Bearer ${inMemoryFirebaseToken}`;
  }
  const tgInitData = getTelegramWebApp()?.initData;
  if (tgInitData) {
    headers['X-Telegram-Init-Data'] = tgInitData;
  }
  return headers;
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers = buildAuthHeaders(
    isFormData ? undefined : { 'Content-Type': 'application/json' }
  );

  const response = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}
