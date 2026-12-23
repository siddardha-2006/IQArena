# AGENTS.md — Career Development Club Quiz Gaming Platform (IQ Arena)

This repository implements the multiplayer room-based quiz gaming platform (**IQ Arena**) built by the **Career Development Club** (with the **Coding Club** login logo reveal). Every AI agent and contributor must follow these rules and consult the companion docs in `docs/` before making changes.

## Documentation Map

- [docs/architecture.md](./docs/architecture.md) — Monorepo layout, runtime modes, room isolation, authentication, and Socket.IO topology.
- [docs/game-rules.md](./docs/game-rules.md) — Stages, timers, wallet economy, 50-50 / Extra Time / Skip formulas, and ranking rules.
- [docs/api-and-sockets.md](./docs/api-and-sockets.md) — REST endpoints and Socket.IO event contracts.
- [docs/database.md](./docs/database.md) — MongoDB collections, relationships, indexes, and transaction/idempotency rules.
- [README.md](./README.md) — Original product specification and blueprint.

## Non-Negotiable Architecture Rules

1. **Backend is authoritative.** The browser renders state and sends intents. Never trust client-supplied wallet balances, purchase amounts, reward amounts, deadlines, correct answers, room IDs, or roles.
2. **Never leak answers (Super Admin only).** Only `ADMIN` may view `correctAnswer`, `acceptedAnswers`, or pre-evaluation `explanation`. Neither `TEAM` nor `HANDLER` payloads/Socket.IO events (`question:revealed`, `room:state`, room question lists, recovery payloads) may ever include answer keys. Project them out at the database query layer or map through explicit DTOs.
3. **Strict room and role isolation.**
   - `ADMIN` can access all rooms, management endpoints, delete/bulk-delete operations, publish/unpublish controls, and emergency `Reset Game`.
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
   - **Monotonic turn ordering:** `GameSession.turnVersion`, per-room FIFO `roomTurnQueue`, and `handlerSnapshotSeq` prevent A→B→A flicker when handlers switch teams rapidly. Keep optimistic UI guarded against stale snapshots.
   - **Range-based stake:** Teams choose `purchaseAmount` within the stage's `[minPurchaseAmount, maxPurchaseAmount]` range; the server validates the range and balance before debiting.
   - Use MongoDB transactions when running on a replica set (Atlas or local/in-memory RS). Keep conditional atomic updates and unique indexes as a second line of defense.
   - An attempt (`QuestionPurchase`) can transition out of `ACTIVE` (or `PENDING_REVIEW`) to a settled state **at most once**.
5. **Single source of truth for contracts.** Shared constants, types, Zod schemas, economy math, and answer evaluation live in `packages/shared` (`@cdc/shared`). Import them in both `apps/server` and `apps/web`.
6. **Persisted shuffle & live published-question sync.** When a game session is prepared, generate a shuffled question order per stage in `roomQuestions` and persist it. Never reshuffle a stage once started.
   - Only **published** active questions (`isPublished !== false`) appear on Team boards and may be purchased (`purchaseQuestion` returns `403 QUESTION_UNPUBLISHED` for unpublished questions).
   - Newly published or toggled questions sync incrementally to active sessions (`order = maxOrder + 1`) via `syncPublishedQuestionsToSessions(...)` and self-healing sync in `getTeamState`.
7. **Server-owned timers.** Store `startedAt` and `deadlineAt` on the attempt. Clients render countdowns purely from `deadlineAt` (adjusted by server clock offset when provided). Late submissions are rejected by the server.
8. **Permanent media storage.** Uploaded question audio files are stored in MongoDB **GridFS** (`audioUploads` bucket) with HTTP `206` byte-range streaming (`apps/server/src/config/uploads.ts`, `apps/server/src/app.ts`) so uploads survive ephemeral container restarts (e.g., Render).

## Current Game Economy & Rules

Source of truth: `packages/shared/src/constants/game.ts`.

- **Initial wallet balance:** `100,000` credits per team.
- **Stage stake ranges & timers:**
  | Stage | Label | Timer (default) | Min Stake | Max Stake | Accent Theme |
  | --- | --- | --- | --- | --- | --- |
  | `EASY` | Easy | `45s` | `750` | `5,000` | Green (`#22C55E`) |
  | `MEDIUM` | Medium | `60s` | `1,500` | `10,000` | Cyan (`#22D3EE`) |
  | `HARD` | Hard | `75s` | `3,000` | `20,000` | Blue (`#2563EB`) |
  | `VERY_HARD` | Very Hard | `90s` | `5,000` | `40,000` | Maroon (`#800020`) |
  | `TRICK_OR_TREAT` | Trick or Treat | `60s` | `1` | Unlimited (`null`, All-In allowed) | Amber (`#F59E0B`) |
- **Question types (strictly 4):**
  1. `MCQ` (prompt + 4 options, 1 correct)
  2. `AUDIO_BASED` (GridFS audio file + 4 options, 1 correct)
  3. `IMAGE_BASED` (image URL + 4 options, 1 correct)
  4. `FILL_IN_BLANK` (`TEXT`, `IMAGE`, or `AUDIO` mode + single expected answer)
  - Every question must be allocated to a stage and has an `isPublished` flag (default `true`).
- **Lifeline limits:**
  - Maximum **`3` lifelines total** across the entire game (`maxLifelinesPerGame: 3`).
  - Each lifeline type (`FIFTY_FIFTY`, `EXTRA_TIME`, `SKIP`) may be used **at most once per game** (unique index `{ sessionId, teamId, type }`).
  - Maximum **`1` lifeline per stage** (`lifelinesPerStage: 1`, `allowLifelineCombination: false`, unique index `{ sessionId, teamId, stage }`).
- **Global Top 10 Leaderboard (1–2–3–4 pyramid layout):**
  - Ranks top 10 teams across all rooms by **Coins ↓ → Lifelines Used ↑ → Wrong Answers ↑**.
- **Pre-Game Waiting Room:**
  - Teams logged in while `!session || session.status === 'CREATED' || session.status === 'READY'` see the waiting room (`PaperCutWaitingBg`) and jump into the arena immediately when `GAME_STATUS` becomes `RUNNING`.
- **Admin Safety & Cleanup Controls:**
  - Delete individual questions, teams, and rooms; bulk-delete or bulk-publish/unpublish questions by stage or selection.
  - Emergency **`Reset Game`** (`POST /api/admin/game/reset`, requires typing `RESET`) wipes gameplay state (`Answer`, `LifelineUsage`, `QuestionPurchase`, `RoomQuestion`, `Wallet`, `Transaction`, `GameSession`) and re-prepares all rooms to `READY` at `EASY` with `100,000` credits while preserving Admin, Handlers, Rooms, Teams, Question Bank, and GridFS audio.

## Frontend Architecture & UX Conventions

- **Unified Liquid Glass + Paper-Cut theme:** Floating glass navbar (`AppShell.tsx`), stage-reactive colors (including royal maroon for `VERY_HARD`), tactile paper-grain overlay, and distinct autonomous paper-cut backgrounds:
  - Sign-In: `PaperCutCareerBg` + morphing liquid-glass `Sign In` button + `UserReactivePaperLayer`
  - Team Waiting Room: `PaperCutWaitingBg`
  - Team Arena: `PaperCutTeamBg` (floating 3D `GiftBoxTile` grid, same room questions locked/revealed across teams)
  - Handler Stage: `PaperCutHandlerBg` (team cards stay fixed in place, scale/glow when selected, remaining question count in top-right)
  - Admin Console: `PaperCutAdminBg`
  - Leaderboard: `PaperCutLeaderboardBg`
- **Coding Club login logo reveal:** `LogoRevealOverlay.tsx` plays `/videos/coding-club-reveal.mp4` (`apps/web/public/videos/coding-club-reveal.mp4`) after **every active login** (`ADMIN`, `HANDLER`, `TEAM`), **skipped on page refresh** (`hydrate()`). Dashboard pre-mounts underneath for instant unveiling; supports unmuted→muted autoplay fallback, Mute/Unmute, `Skip`, `Escape`, `15s` safety fallback, and `prefers-reduced-motion`.
- **Full-screen answer feedback + Web Audio SFX:**
  - `VictoryCheerOverlay.tsx` (**`CORRECT`** only — never "winner") with rays, shockwave rings, 112 particles, rolling credit counter, 3D cursor tilt, and click bonus bursts.
  - `WrongEarthquakeOverlay.tsx` (**`WRONG`** only — boxless giant letters slamming from sides/top + full-page earthquake dropping visible UI elements to the floor and snapping back via `clearProps`).
  - `apps/web/src/lib/soundEffects.ts` synthesizes zero-latency Web Audio API soundscapes choreographed to both overlays (`confetti`/`fireworks`/`cyber`/`trophy` fanfares, credit ticks, earthquake rumble, letter whooshes, collision slam + buzzer, floor thuds, reassembly shimmer, click burst/aftershock SFX). Includes persistent mute toggle (`iq-arena-sfx-muted`) in `AppShell.tsx`.
- **Live data sync:** Socket.IO drives instant updates; Admin, Handler, and Team dashboards also perform 5-second silent polling.
- **Animation hygiene:** Respect `prefers-reduced-motion`. Animate `transform` and `opacity`; use Framer Motion for UI transitions and GSAP for stage/celebration/background sequences. Never delay submitting an answer or activating a lifeline for decorative animations.
- **Styling:** Tailwind CSS v3 — stick to standard opacity modifiers (`/50`, `/60`, `/70`, `/75`, `/80`, `/90`, `/95`) or arbitrary values (`/[0.52]`). Avoid non-standard tokens like `/8`, `/52`, `/58`, `/72`, `/78`, `/88`.

## Development & Deployment Commands

```powershell
# Install workspace dependencies
npm install

# Run shared build (automatically built in dev/build)
npm run build --workspace=@cdc/shared

# Start backend + frontend in dev mode (uses Atlas when USE_MEMORY_DB=false, in-memory RS when true)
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

- **Deployment:** Frontend on **Vercel** (`apps/web/vercel.json`, `VITE_API_URL`), backend on **Render** (`render.yaml`, build uses `npm install --include=dev` so `@types/*` packages install when `NODE_ENV=production`), database on **MongoDB Atlas** (`cdc_gaming`).
- **Environment & secrets:** Never commit `apps/server/.env`, credentials, JWT secrets, or Atlas URIs. Cross-origin cookie auth uses `sameSite: env.COOKIE_SECURE ? 'none' : 'lax'`.
- **Local PowerShell note:** This repo is developed on Windows PowerShell 5.1 — use `;` (not `&&`/`||`).

## Coding Conventions

- TypeScript strict mode across all workspaces.
- Validate every REST request body/query/params and every Socket.IO payload with Zod schemas from `@cdc/shared`.
- Never log secrets, password hashes, JWT tokens, or raw cookies.

## Local Seeded Credentials (Development Only)

When running with `USE_MEMORY_DB=true` or after running `npm run seed --workspace=@cdc/server`:
- **Admin:** `admin` / `Admin@1234`
- **Event Handlers:** `handler1` .. `handler5` / `Handler@1234` (assigned to rooms `ROOM-A` .. `ROOM-E`)
- **Teams:** `team1` .. `team5` / `Team@1234` (Room A demo teams; additional rooms created ready for assignment)

Change all credentials and JWT secrets before any live event.
