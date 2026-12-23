# REST API & Socket.IO Contract

All REST endpoints are prefixed with `/api`. Request and response payloads are validated with Zod schemas in `@cdc/shared`.

## REST Endpoints

### Health
- `GET /api/health` — Returns `{ status: "ok", mode, db, redis, serverTime }`.

### Auth (`/api/auth`)
- `POST /api/auth/login` — Body: `{ username, password }`. Sets `cdc_access` HTTP-only cookie and returns user/team/room profile.
- `POST /api/auth/logout` — Clears cookie and logs audit event.
- `GET /api/auth/me` — Returns authenticated user, team, and assigned room summary.

### Admin (`/api/admin`, role: `ADMIN`)
- `GET /api/admin/overview` — Aggregated counts (rooms, teams, handlers, questions, active sessions).
- `GET /api/admin/rooms` / `POST /api/admin/rooms` / `PATCH /api/admin/rooms/:roomId`
- `GET /api/admin/handlers` / `POST /api/admin/handlers` / `PATCH /api/admin/handlers/:userId`
- `GET /api/admin/teams` / `POST /api/admin/teams` / `PATCH /api/admin/teams/:teamId`
- `POST /api/admin/wallets/adjust` — Compensating `ADMIN_ADJUSTMENT` ledger entry.
- `GET /api/admin/questions` / `POST /api/admin/questions` / `PATCH /api/admin/questions/:id` / `DELETE /api/admin/questions/:id`
- `POST /api/admin/questions/bulk` — Bulk JSON import of questions.
- `POST /api/admin/sessions/:roomId/prepare` — Creates/prepares independent `GameSession` with persisted shuffled `roomQuestions` and initializes team wallets.
- `POST /api/admin/sessions/:roomId/control` — Action: `START | PAUSE | RESUME | END | SET_STAGE`.
- `GET /api/admin/leaderboard` — Query: `?roomId=` (optional; omits for overall leaderboard).
- `GET /api/admin/audit-logs` — Recent administrative and handler actions.
- `GET /api/admin/transactions` — Recent wallet transactions (filterable by `roomId` / `teamId`).
- `GET /api/admin/export/:type` — CSV export for `teams`, `answers`, or `transactions`.

### Event Handler (`/api/handler`, role: `HANDLER` scoped to `assignedRoomId`)
- `GET /api/handler/room` — Assigned room, active session, connected teams, active attempts, pending manual reviews.
- `POST /api/handler/session/control` — Action: `START | PAUSE | RESUME | END | SET_STAGE` (respects `allowHandlerPause`).
- `POST /api/handler/turn/select-team` — Body: `{ teamId: string | null }`. Selects (or clears) the team allowed to purchase one question next; rejected if any team currently has an `ACTIVE` question.
- `POST /api/handler/attempts/:attemptId/evaluate` — Manual evaluation for `PENDING_REVIEW` descriptive answers (`{ isCorrect, note? }`).
- `GET /api/handler/leaderboard` — Room leaderboard.
- `GET /api/handler/activity` — Room activity log (recent attempts and audit entries).

### Team (`/api/team`, role: `TEAM` scoped to own `teamId` and `roomId`)
- `GET /api/team/state` — Room status, current stage, wallet balance, stage question grid (sanitized—NO answers), active attempt (with `deadlineAt`, `removedOptions`, `extraTimeSeconds`), lifeline usage for current stage, and `serverTime`.
- `POST /api/team/questions/purchase` — Body: `{ questionId, purchaseAmount, idempotencyKey }`. Validates `purchaseAmount` within the stage's `[minPurchaseAmount, maxPurchaseAmount]` range and wallet balance, and enforces the **single active team per room** lock. Returns revealed question, attempt, `deadlineAt`, updated wallet balance.
- `POST /api/team/attempts/:attemptId/lifeline` — Body: `{ type: "FIFTY_FIFTY" | "EXTRA_TIME" | "SKIP", extraSeconds?, idempotencyKey }`.
- `POST /api/team/attempts/:attemptId/answer` — Body: `{ answer, idempotencyKey }`.
- `GET /api/team/transactions` — Team's append-only wallet transaction history.
- `GET /api/team/leaderboard` — Room leaderboard (and overall rank summary).

## Socket.IO Events

Handshake reads `cdc_access` HTTP-only cookie (with `withCredentials: true`). Unauthorized sockets are rejected immediately.

### Client → Server
| Event | Payload | Authorization |
|---|---|---|
| `room:join` | `{}` (room inferred from JWT!) | Any authenticated user |
| `game:start` | `{}` | `HANDLER` (assigned room) or `ADMIN` |
| `question:purchase` | `{ questionId, purchaseAmount, idempotencyKey }` | `TEAM` |
| `lifeline:activate` | `{ attemptId, type, extraSeconds?, idempotencyKey }` | `TEAM` |
| `answer:submit` | `{ attemptId, answer, idempotencyKey }` | `TEAM` |

### Server → Client
| Event | Target Channel | Purpose |
|---|---|---|
| `room:state` | Single socket | Full authorized snapshot + `serverTime` |
| `session:recovered` | `room:<roomId>:team:<teamId>` | Restores active attempt & exact `deadlineAt` after reconnect |
| `session:superseded` | Previous team socket | Alerts replaced tab that another active session took over |
| `team:presence` | `room:<roomId>` | Online/offline team connectivity update |
| `game:status` | `room:<roomId>` | Status changed (`READY`, `RUNNING`, `PAUSED`, `COMPLETED`) |
| `stage:change` | `room:<roomId>` | Stage changed (`EASY`..`TRICK_OR_TREAT`) |
| `question:revealed` | Team + Handler | Newly purchased question (text + options only; **never** includes `correctAnswer` for Team or Handler) |
| `timer:started` | Team + Handler | `{ attemptId, startedAt, deadlineAt, durationSeconds, serverTime }` |
| `lifeline:updated` | Team + Handler | Updated `removedOptions`, `deadlineAt`, `potentialReturn`, or skip confirmation |
| `answer:evaluated` | Team + Handler | Result (`ANSWERED_CORRECT`, `ANSWERED_WRONG`, `SKIPPED`, `EXPIRED`, `PENDING_REVIEW`), reward/refund, explanation |
| `wallet:updated` | Team (+ Handler overview) | Authoritative balance & latest transaction |
| `leaderboard:updated` | `room:<roomId>` | Refreshed room leaderboard |
| `room:turn` | `room:<roomId>` | Room-wide lock status (`{ activeTurn: { teamId, teamName, deadlineAt, stage } \| null }`) — never leaks question text or answers |
