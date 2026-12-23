# Database Schema & Transaction Safety

## Collections

| Collection | Purpose | Key Indexes |
|---|---|---|
| `users` | Login credentials & role (`ADMIN`, `HANDLER`, `TEAM`) | `username` (unique) |
| `rooms` | Room config (`name`, `code`, `status`, `assignedHandlerId`, `defaultWalletBalance`, `allowHandlerPause`) | `code` (unique) |
| `teams` | Team profile (`name`, `members[]`, `logoUrl`, `roomId`, `userId`) | `roomId`, `userId` (unique) |
| `questions` | Master question bank (150 questions across 5 stages) | `stage`, `isActive` |
| `gameSessions` | Independent room game session | `roomId`, `(roomId, status)` |
| `roomQuestions` | Persisted shuffled question order per `(sessionId, stage)` | `(sessionId, stage, order)` (unique), `(sessionId, questionId)` (unique) |
| `wallets` | Current team balance per session | `(teamId, sessionId)` (unique) |
| `transactions` | Append-only wallet ledger | `idempotencyKey` (unique), `(walletId, createdAt)` |
| `questionPurchases` | Purchase & active/settled attempt record | `(sessionId, questionId)` (unique — room-wide lock once bought), `(sessionId, roomId)` partial unique where `status = 'ACTIVE'`, `(teamId, status)`, `idempotencyKey` (unique) |
| `answers` | Submitted answers & manual/auto evaluation metadata | `attemptId` (unique) |
| `lifelineUsage` | Per-team per-stage lifeline activation records | `(sessionId, teamId, stage, type)` (unique if 1/stage), `idempotencyKey` (unique) |
| `auditLogs` | Administrative and handler actions | `(roomId, createdAt)`, `createdAt` |

## Concurrency & Safety Rules

1. **Duplicate purchase prevention:** Unique compound index on `(sessionId, teamId, questionId)` plus `idempotencyKey` unique index on `questionPurchases` and `transactions`.
2. **One active question per room (single-team turn lock):** Enforced by a partial unique index `{ sessionId: 1, roomId: 1 }` with `partialFilterExpression: { status: "ACTIVE" }` plus an in-transaction check before debiting the wallet. No other team in the same room can purchase a question until the active attempt is settled or expired.
3. **Stake range enforcement:** Server verifies `purchaseAmount` is an integer within the stage's `[minPurchaseAmount, maxPurchaseAmount]` before debiting the wallet.
3. **Prevent negative balance:** Atomic conditional filter `{ _id: walletId, balance: { $gte: purchaseAmount } }` with `$inc: { balance: -purchaseAmount, version: 1 }`.
4. **Exactly-once settlement:** Conditional update `{ _id: attemptId, status: { $in: ["ACTIVE", "PENDING_REVIEW"] } }` guarantees that simultaneous answer submit + expiry sweep or duplicate requests can only settle once.
5. **Answer confidentiality (Super Admin only):** Both `TEAM` and `HANDLER` queries explicitly exclude `correctAnswer` and `acceptedAnswers` via projection (fields have `select: false` on `QuestionModel`). Only `ADMIN`-scoped endpoints opt in via `.select('+correctAnswer +acceptedAnswers +explanation')`.
