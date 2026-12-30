# Frames — Telegram Bulk Photo Composition Bot

Frames is a Telegram-only bot that prepares and publishes large batches of framed photographs. Administrators upload a PNG template, send photographs, and Frames composites the template over each photograph without altering the original image. Results are returned as grouped Telegram albums and can be published to configured destinations.

## Non-negotiable invariants

1. Never alter, crop, stretch, or AI-regenerate uploaded photographs.
2. Always preserve exact post-EXIF dimensions on output.
3. Always sanitize SVG uploads and verify MIME types from magic bytes.
4. Always enforce admin authorization server-side.
5. The template is an overlay, not a replacement for the original photograph.

## Commands

- `/start` — Welcome and instructions.
- `/help` — Usage help.
- `/new` — Start a publishing session.
- `/finish` — Finish uploading and process.
- `/cancel` — Cancel the current session.
- `/template` — Manage PNG templates (admin).
- `/destinations` — Manage publishing destinations (admin).
- `/history` — View previous sessions (admin).
- `/admin` — Administrative overview (admin).

## Technology stack

- TypeScript, Node.js
- Telegraf (Telegram bot)
- Express (webhooks, health)
- Neon PostgreSQL via Drizzle ORM
- Neon Object Storage
- Sharp, @resvg/resvg-js

## Setup

1. Copy `.env.example` to `.env` and fill values.
2. `npm install`
3. `npm run dev` (or `npm run bot` for long polling)

## Testing

- `npm test`
- `npm run lint`
- `npm run build`
