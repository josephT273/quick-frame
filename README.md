# Selam Frame — Ethiopian Christian Photo Composition Platform

A production-ready **Minimal Portrait** photo composition platform built for the Ethiopian Christian community, accessible via **Telegram Bot**, **Telegram Mini App**, and **Standalone Web Application**.

## Core Philosophy

**Selam Frame is a deterministic photo composition engine, not a generative AI image editor.**
Uploaded photographs are never cropped, stretched, filtered, or regenerated. Original pixel dimensions are preserved faithfully after EXIF orientation normalization (e.g. `1920×1080 → 1920×1080`, `4032×3024 → 4032×3024`).

## Key Features

- **Two Photograph Categories with Amharic Content**:
  - **Single-Person Photograph**: `እኔም እገኛለዉ`
  - **Group Photograph**: `እኛም እንገኛለን` + Deuteronomy 32:12 (`እግዚአብሔር ብቻውን መራው፤ ከእርሱም ጋር ሌላ አምላክ አልነበረም።` — `ኦሪት ዘዳግም 32:12`) with distinctive warm-gold (`#D6AE55`) emphasis on **`ብቻውን መራው`**.
- **Six Database-Backed Minimal Portrait Templates**:
  - Single: *Minimal Portrait* (default), *Elegant Scripture*, *Modern Fellowship*.
  - Group: *Minimal Group* (default), *Elegant Scripture Group*, *Fellowship Campaign*.
- **Top Horizontal Asset Library**:
  - Positioned directly below the main navigation for effortless one-tap addition of Church Logos, Fellowship Logos, Christian Symbols, Decorative Elements, Illustrations, and Campaign Graphics.
  - Supports transparent PNG, WebP, and sanitized SVG uploads from both users and administrators.
- **Deterministic Sharp + Resvg Image Composition Engine**:
  - Bundles local `Noto Sans Ethiopic` and `Noto Serif Ethiopic` TTF fonts (`public/fonts/`) for 100% deterministic Amharic glyph rendering in both browser preview and server-side PNG/JPEG exports.
- **Telegram Bot & Mini App Integration**:
  - Built with `grammY` (`/start`, `/app`, `/help`, `/templates`, `/about`, `/admin`).
  - Validates Telegram WebApp `initData` via HMAC-SHA256 on the backend.
  - Supports Telegram `MainButton`, `BackButton`, `HapticFeedback`, private-chat photo delivery (`Send to Telegram`), and clean standalone web fallback.
- **Role-Based Administration Dashboard**:
  - Overview KPIs, Template CRUD + versioning, Asset Library management, dynamic Amharic text & brand color settings, storage retention cleanup, and user role management.

## Running Locally

```bash
npm install
npm run dev       # Starts full-stack Express + Vite server on http://localhost:3000
npm run test      # Runs automated image-preservation, auth, SVG security, and editor history tests
npm run lint      # TypeScript type-check
npm run build     # Builds production client bundle
npm run bot       # Optional standalone long-polling Telegram Bot runner (or use POST /api/telegram/webhook)
```

## Environment Variables

Configure secrets in your deployment environment (see `.env.example`):

- `TELEGRAM_BOT_TOKEN` — Telegram Bot API token from `@BotFather`
- `TELEGRAM_WEBHOOK_SECRET` — Optional webhook verification secret
- `TELEGRAM_MINI_APP_URL` — Public HTTPS URL for the Telegram Mini App
- `ADMIN_EMAILS` / `ADMIN_TELEGRAM_IDS` — Comma-separated administrator allowlists
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Provisioned Cloud SQL PostgreSQL variables
