import type { NextFunction, Request, Response } from 'express';
import { verifyNeonAuthToken } from '../lib/neon-auth-server.ts';
import { verifyTelegramInitData } from '../lib/auth/telegram.ts';
import { upsertNeonAuthUser, upsertTelegramUser } from '../db/repository.ts';
import type { AuthUser } from '../shared/types.ts';

export interface AppRequest extends Request {
  authUser?: AuthUser;
  sessionKey?: string;
}

const SESSION_KEY_REGEX = /^[a-zA-Z0-9_-]{12,80}$/;

/**
 * Resolves caller identity without blocking guest composition workflows:
 * 1. Verifies Telegram WebApp initData HMAC-SHA256 if X-Telegram-Init-Data header is supplied.
 * 2. Otherwise verifies Neon Auth JWT if Authorization: Bearer <token> is supplied.
 * 3. Extracts validated anonymous X-Session-Key (for standalone guest photo ownership isolation).
 */
export async function resolveOptionalAuth(
  req: AppRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const sessionHeader = req.header('x-session-key') || (typeof req.query.sk === 'string' ? req.query.sk : '');
  if (sessionHeader && SESSION_KEY_REGEX.test(sessionHeader)) {
    req.sessionKey = sessionHeader;
  }

  const tgInitData = req.header('x-telegram-init-data');
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (tgInitData && botToken) {
    const verified = verifyTelegramInitData(tgInitData, botToken);
    if (verified.ok) {
      try {
        req.authUser = await upsertTelegramUser(verified.user);
        next();
        return;
      } catch (err) {
        console.error('Failed to sync Telegram user in middleware:', err);
      }
    }
  }

  const authHeader = req.header('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const decoded = await verifyNeonAuthToken(token);
        req.authUser = await upsertNeonAuthUser(
          decoded.uid,
          decoded.email,
          decoded.name,
          decoded.isAdmin
        );
      } catch (err) {
        console.error('Invalid Neon Auth token:', err instanceof Error ? err.message : err);
      }
    }
  }

  next();
}

export function requireAuth(req: AppRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in or launch via Telegram.' });
    return;
  }
  if (req.authUser.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Your account is currently suspended.' });
    return;
  }
  next();
}

export function requireAdmin(req: AppRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  if (req.authUser.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden: administrator privileges required.' });
    return;
  }
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory sliding window rate limiter to protect upload and Sharp rendering endpoints.
 */
export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const buckets = new Map<string, RateBucket>();

  return (req: AppRequest, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key =
      req.authUser?.uid ||
      req.sessionKey ||
      req.ip ||
      req.socket.remoteAddress ||
      'unknown';

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      // Prune map opportunistically
      if (buckets.size > 2000) {
        for (const [k, b] of buckets.entries()) {
          if (b.resetAt <= now) buckets.delete(k);
        }
      }
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retrySec} seconds and try again.`,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
