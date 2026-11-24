# AGENTS.md — Selam Frame Engineering Guide

## Architecture Summary

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (Vite dev middleware in `server.ts`, static `dist/` in production).
- **Backend**: Express (`server.ts`) on port 3000 with Zod validation, Multer memory uploads, sliding-window rate limiting, and RBAC middleware (`src/middleware/auth.ts`).
- **Database**: Cloud SQL PostgreSQL via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`, `src/db/repository.ts`). Uses the `pg.Pool` Object Method with lazy connection (never eager startup probes).
- **Image Engine**: `src/lib/image/composer.ts` uses `sharp` (EXIF `.rotate()`, alpha-safe compositing) and `@resvg/resvg-js` with bundled `public/fonts/Noto*Ethiopic*.ttf` fonts.
- **Telegram Integration**: `src/lib/telegram/bot.ts` (grammY), `src/lib/auth/telegram.ts` (HMAC-SHA256 `initData` verification), `src/lib/telegram/webapp.ts` (Mini App SDK bridge).

## Non-Negotiable Invariants

1. Never alter, crop, stretch, or AI-regenerate uploaded photographs.
2. Always preserve exact post-EXIF dimensions on output.
3. Always sanitize SVG uploads (`src/lib/security/svg-sanitizer.ts`) and verify file MIME types from magic bytes.
4. Always enforce admin authorization server-side via `requireAdmin`.
5. Keep client preview and server rendering synchronized via `CompositionLayer` relative percentages (`0..100`).
