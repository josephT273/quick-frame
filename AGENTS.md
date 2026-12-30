# AGENTS.md — Frames Engineering Guide

## Architecture Summary

- **Product**: Frames is a Telegram-only bot. There is no standalone web application, React frontend, Mini App, or browser editor.
- **Backend**: Express (`server.ts`) on port 3000 for Telegram webhooks and health checks, with Zod validation, Multer memory uploads, sliding-window rate limiting, and RBAC middleware (`src/middleware/auth.ts`).
- **Database**: Neon PostgreSQL via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`, `src/db/repository.ts`). Uses the `pg.Pool` Object Method with lazy connection (never eager startup probes).
- **Image Engine**: `src/lib/image/composer.ts` uses `sharp` (EXIF `.rotate()`, alpha-safe compositing) and `@resvg/resvg-js` with bundled `public/fonts/Noto*Ethiopic*.ttf` fonts.
- **Telegram Integration**: `src/lib/telegram/bot.ts` (Telegraf), `src/lib/auth/telegram.ts` (HMAC-SHA256 `initData` verification).

## Non-Negotiable Invariants

1. Never alter, crop, stretch, or AI-regenerate uploaded photographs.
2. Always preserve exact post-EXIF dimensions on output.
3. Always sanitize SVG uploads (`src/lib/security/svg-sanitizer.ts`) and verify file MIME types from magic bytes.
4. Always enforce admin authorization server-side via `requireAdmin`.
5. Keep client preview and server rendering synchronized via `CompositionLayer` relative percentages (`0..100`).
