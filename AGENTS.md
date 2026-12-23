# AGENTS.md — Career Development Club Quiz Gaming Platform (IQ Arena)

This repository implements the multiplayer room-based quiz gaming platform specified in [README.md](./README.md). Every AI agent and contributor must follow these rules and consult the companion docs in `docs/` before making changes.

## Documentation Map

- [docs/architecture.md](./docs/architecture.md) — Monorepo layout, runtime modes, room isolation, authentication, and Socket.IO topology.
- [docs/game-rules.md](./docs/game-rules.md) — Stages, timers, wallet economy, 50-50 / Extra Time / Skip formulas, descriptive review, and ranking rules.
- [docs/api-and-sockets.md](./docs/api-and-sockets.md) — REST endpoints and Socket.IO event contracts.
- [docs/database.md](./docs/database.md) — MongoDB collections, relationships, indexes, and transaction/idempotency rules.
- [README.md](./README.md) — Original product specification and blueprint.

## Non-Negotiable Architecture Rules

1. **Backend is authoritative.** The browser renders state and sends intents. Never trust client-supplied wallet balances, purchase amounts, reward amounts, deadlines, correct answers, room IDs, or roles.
2. **Never leak answers (Super Admin only).** Only `ADMIN` may view `correctAnswer`, `acceptedAnswers`, or pre-evaluation `explanation`. Neither `TEAM` nor `HANDLER` payloads/Socket.IO events (`question:revealed`, `room:state`, room question lists, manual review queues, recovery payloads) may ever include answer keys. Project them out at the database query layer or map through explicit DTOs.
3. **Strict room and role isolation.**
   - `ADMIN` can access all rooms and management endpoints.
   - `HANDLER` can access **only** `user.assignedRoomId`.
   - `TEAM` can access **only** `team.roomId` and its own `teamId` wallet/attempts.
   - Socket.IO rooms are assigned strictly by the server after verifying the auth cookie/JWT handshake:
     - `room:<roomId>`
     - `room:<roomId>:handler`
     - `room:<roomId>:team:<teamId>`
4. **Atomic, idempotent wallet ledger.**
   - `transactions` is append-only. Never edit or delete historical ledger entries; use compensating transactions.
   - Every purchase and settlement uses a unique `idempotencyKey`.
   - **Single active team per room (handler-selected turn):** Event Handler clicks a team card to select `session.selectedTeamId`. Only that selected team may purchase **one** question; once the question finishes (answered, skipped, expired, or submitted for review), `selectedTeamId` clears automatically so the handler chooses the next team. At most one `ACTIVE` attempt may exist per room (partial unique index `{ sessionId, roomId }` where `status: 'ACTIVE'`).
   - **Range-based stake:** Teams choose `purchaseAmount` within the stage's `[minPurchaseAmount, maxPurchaseAmount]` range (e.g., Easy `100–5,000`); the server validates the range and balance before debiting.
   - Use MongoDB transactions when running on a replica set (Atlas or local/in-memory RS). Keep conditional atomic updates and unique indexes as a second line of defense.
   - An attempt (`QuestionPurchase`) can transition out of `ACTIVE` (or `PENDING_REVIEW`) to a settled state **at most once**.
5. **Single source of truth for contracts.** Shared constants, types, Zod schemas, economy math, and answer evaluation live in `packages/shared` (`@cdc/shared`). Import them in both `apps/server` and `apps/web`.
6. **Persisted shuffle per room.** When a game session is prepared, generate a shuffled question order per stage in `roomQuestions` and persist it. Never reshuffle a stage once started.
7. **Server-owned timers.** Store `startedAt` and `deadlineAt` on the attempt. Clients render countdowns purely from `deadlineAt` (adjusted by server clock offset when provided). Late submissions are rejected by the server.

## Development Commands

```powershell
# Install workspace dependencies
npm install

# Run shared build (automatically built in dev/build)
npm run build --workspace=@cdc/shared

# Start backend + frontend in dev mode (runs with in-memory MongoDB RS if USE_MEMORY_DB=true)
npm run dev

# Seed sample rooms, teams, handlers, admin, and 150 questions (only needed with external MongoDB)
npm run seed --workspace=@cdc/server

# Run unit tests
npm test

# Type-check all workspaces
npm run typecheck

# Production build
npm run build
```

## Coding Conventions

- TypeScript strict mode across all workspaces.
- Validate every REST request body/query/params and every Socket.IO payload with Zod schemas from `@cdc/shared`.
- Never log secrets, password hashes, JWT tokens, or raw cookies.
- Respect `prefers-reduced-motion` in animations. Animate `transform` and `opacity`; use Framer Motion for UI transitions and GSAP for stage/victory sequences.
- Use Tailwind design tokens from `README.md` (`#080B12` bg, `#101827` surface, `#2563EB` primary, `#22D3EE` accent, `#8B5CF6` purple, `#22C55E` success, `#EF4444` danger, `#F8FAFC` text, `#94A3B8` muted).
- Keep UI interactions responsive and non-blocking; never delay submitting an answer or activating a lifeline for decorative animations.

## Local Seeded Credentials (Development Only)

When running with `USE_MEMORY_DB=true` or after running `npm run seed --workspace=@cdc/server`:
- **Admin:** `admin` / `Admin@1234`
- **Event Handlers:** `handler1` .. `handler5` / `Handler@1234` (assigned to rooms `ROOM-A` .. `ROOM-E`)
- **Teams:** `team1` .. `team5` / `Team@1234` (Room A demo teams; additional rooms created ready for assignment)

Change all credentials and JWT secrets before any live event.
