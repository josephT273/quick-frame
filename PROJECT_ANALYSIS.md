# Project Analysis — Frames

## 1. What the application does

Frames is a Telegram-only bulk photo composition bot for the Ethiopian Christian community. Users upload a photograph (or pick a sample), choose Single or Group, and the system composites a frame, Amharic headline, Bible verse, reference, scrim, and decorative motifs on top. The original photograph pixels are never altered; exact post-EXIF dimensions are preserved. Output is PNG or JPEG at full resolution.

Delivery channels:
- Standalone web app (React SPA).
- Telegram Bot (Telegraf): receives photos, applies frame, returns framed photo.
- Telegram Mini App: web app launched inside Telegram with initData auth.

Administration is role-based (ADMIN) and covers templates, assets, settings, users, stats, retention cleanup, Telegram webhook management.

## 2. Architecture

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (Vite). State is local React state; auth via Neon Auth client + Telegram bridge.
- **Backend**: Express app (`createApiApp` in `server.ts`), also wrapped by `api/index.ts` for Vercel. Zod validation, Multer memory uploads, in-memory rate limiting, RBAC middleware.
- **Database**: Neon PostgreSQL via Drizzle ORM. Lazy seeding on first request. Schema in `src/db/schema.ts`.
- **Storage**: Neon Object Storage (S3-compatible) via `files-sdk`. Keys like `uploads/<id>.jpg`, `assets/<id>.png`, `generated/<id>.png`.
- **Image engine**: Sharp (EXIF rotate, alpha compositing) + `@resvg/resvg-js` with bundled Noto Ethiopic fonts. `src/lib/image/composer.ts`.
- **Telegram**: Telegraf bot in `src/lib/telegram/bot.ts`; `initData` HMAC verification in `src/lib/auth/telegram.ts`; Mini App SDK bridge in `src/lib/telegram/webapp.ts`.

## 3. Technology inventory

| Area | Technology | Where used | Verdict |
|---|---|---|---|
| Language | TypeScript/TSX | All src | Keep |
| Frontend framework | React 19 | src/App.tsx, components | Keep |
| Styling | Tailwind CSS v4 | src/index.css, components | Keep |
| Bundler | Vite 8 | vite.config.ts | Keep |
| Backend | Express 4 | server.ts | Keep |
| Validation | Zod 4 | src/shared/validation.ts, server.ts | Keep |
| ORM | Drizzle 0.45 + pg | src/db | Keep |
| DB | Neon PostgreSQL | DATABASE_URL | Keep |
| Auth | Neon Auth (@neon/auth) | src/lib/neon-auth*.ts | Keep |
| Auth | Telegram initData HMAC | src/lib/auth/telegram.ts | Keep |
| Storage | files-sdk (Neon) | src/lib/storage/local-storage.ts | Keep |
| Images | Sharp 0.35 | composer, frame-converter, server | Keep |
| Images | @resvg/resvg-js | composer | Keep |
| Telegram bot | Telegraf 4 | src/lib/telegram/bot.ts | Keep (README previously said grammY — corrected) |
| Tests | Node test runner + tsx | src/**/*.test.ts | Keep; fix glob |
| Deploy | Vercel / Docker | vercel.json, Dockerfile | Keep |

## 4. Feature implementation status

Implemented:
- Photo upload with magic-byte MIME detection, EXIF dimension normalization, ownership isolation.
- Sample photo selection with natural dimensions.
- Template selection and category switching.
- Asset toolbar add/upload, drag/resize/rotate/opacity in preview.
- Deterministic server-side composition with text wrapping, highlight phrase, scrim, decorative motifs, SVG/PNG overlays.
- PNG/JPEG export with exact dimensions.
- Generation history (list, preview, download, delete).
- Telegram bot photo framing flow with share buttons.
- Telegram Mini App integration (MainButton, BackButton).
- Admin dashboard: stats, templates CRUD + versioning, assets, settings, users, cleanup, webhook management.
- SVG sanitization and path traversal protection.
- Rate limiting on upload/generate.

Partial / limited:
- In-memory ownership/idempotency maps do not share across serverless instances (noted in code).
- `userAssets` table is written but not read back.
- No automated tests for API routes (only unit tests for env, auth, SVG, history, composer).
- No lint script beyond tsc (no ESLint config present).

Missing:
- DB migrations tooling invocation docs (drizzle-kit present but no npm script).
- Health check beyond `/api/health`.
- Observability/logging beyond console.

## 5. Code quality assessment

Strengths:
- Clear separation of concerns (db/repository, lib, middleware, shared).
- Strong invariants enforced server-side (MIME magic bytes, SVG sanitization, requireAdmin).
- Deterministic rendering with bundled fonts.
- Good test coverage of core invariants (image dimensions, EXIF, SVG, auth).
- Zod validation on all admin/generation inputs.

Weaknesses:
- Large `server.ts` (single file with all routes) — ~1000 lines.
- In-memory Maps for ownership/idempotency break in serverless multi-instance.
- Test script glob did not recurse (fixed).
- README was outdated (Cloud SQL, grammY references) — corrected.
- No ESLint/Prettier config; style relies on tsc only.
- Some duplicated logic between web generation and bot generation (frame layers, composition).
- `getGenerationJobById` returns raw DB row; callers depend on column names.

## 6. Identified issues

- Test script glob `src/**/*.test.ts` unquoted did not match nested test files. Fixed by quoting.
- README referenced Cloud SQL and grammY, but actual stack is Neon + Telegraf. Corrected.
- `resolveOptionalAuth` reads `process.env.TELEGRAM_BOT_TOKEN` directly (not validated env). Low risk; token optional.
- Admin stats `recentJobs` omits preview/download URLs by design (privacy).
- `markGenerationJobCompleted` overwrites originalWidth/Height with composed dimensions (minor semantic oddity).

## 7. Technical debt

- Monolithic `server.ts`.
- In-memory state for ownership/idempotency.
- No migration npm scripts.
- No request-level logging or tracing.
- Frontend has no code-splitting beyond Vite defaults.

## 8. Security assessment

- Admin routes protected by `requireAdmin` (server-side). Good.
- SVG sanitized; magic-byte MIME detection. Good.
- Path traversal protection in storage and public overlay loader. Good.
- Rate limiting on upload/generate. Good.
- Session keys validated by regex. Good.
- Potential: in serverless fallback, any authenticated/session caller can read any `uploads/` key (random keys; acceptable but worth noting).
- No CSRF protection on cookie-less API (uses Bearer tokens / initData; acceptable).
- No input size limits on JSON beyond 4mb (acceptable).
- Image dimensions capped at 10000px. Good.

## 9. Limitations

- Requires Neon Postgres/Auth/Storage provisioning.
- Telegram features require bot token and public HTTPS.
- No offline support.
- In-memory state not shared across instances.
