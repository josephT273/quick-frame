# Roadmap — Frames

## Critical fixes

- [x] Fix `npm test` glob so nested tests run.
- [x] Correct README technology references (Neon, Telegraf).
- [ ] Add npm scripts for Drizzle migrations (`db:generate`, `db:migrate`, `db:push`).
- [ ] Add a real ESLint + Prettier setup for consistent style.

## Missing functionality

- [ ] Persist upload ownership in database instead of in-memory Map (serverless-safe).
- [ ] Persist idempotency keys in database or Redis.
- [ ] Add API-level integration tests for auth, uploads, generation, admin.
- [ ] Add pagination to generation history and admin lists.
- [ ] Add export of admin stats (CSV/JSON).

## Architecture improvements

- [ ] Split `server.ts` into route modules under `src/routes/`.
- [ ] Extract shared composition layer building (web + bot) into one module.
- [ ] Add a service layer between routes and repository.
- [ ] Replace in-memory state with database-backed state.
- [ ] Add graceful shutdown and pool cleanup.

## Performance improvements

- [ ] Add caching headers for immutable assets.
- [ ] Stream large image responses instead of buffering where possible.
- [ ] Add client-side code splitting for admin dashboard.
- [ ] Optimize bundle size (currently ~478 kB JS).

## Security improvements

- [ ] Bind upload ownership to DB records for serverless correctness.
- [ ] Add rate limiting per IP in addition to per user/session.
- [ ] Add audit log for admin actions.
- [ ] Validate and cap SVG size before sanitization.
- [ ] Add CSP headers to HTML responses.

## UI/UX improvements

- [ ] Add loading skeletons for bootstrap.
- [ ] Improve mobile layout of asset toolbar.
- [ ] Add keyboard shortcuts for layer operations.
- [ ] Add undo/redo in the web editor (history module exists; wire to UI).

## Long-term enhancements

- [ ] Multi-language UI (Amharic/English).
- [ ] Additional templates and asset packs.
- [ ] Batch processing of multiple photos.
- [ ] Public gallery of shared generations.
- [ ] Analytics dashboard.
