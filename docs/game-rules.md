# Game Rules & Economy Specification

These rules reflect the README blueprint and codify the confirmed implementation defaults from "Open Product Decisions". All configurable values live in `packages/shared/src/constants/game.ts`.

## Stages & Timers

| Stage Key | Label | Order | Standard Duration | Stake Range (Min–Max) | Default Questions |
|---|---|---|---|---|---|
| `EASY` | Easy | 1 | 45 seconds | `100 – 5,000` | 30 |
| `MEDIUM` | Medium | 2 | 60 seconds | `200 – 7,500` | 30 |
| `HARD` | Hard | 3 | 75 seconds | `500 – 10,000` | 30 |
| `VERY_HARD` | Very Hard | 4 | 90 seconds | `800 – 15,000` | 30 |
| `TRICK_OR_TREAT` | Trick or Treat | 5 | Per-question (`durationSeconds`) | `1,000 – 20,000` | 30 |

Total per complete game: **150 questions**.

## Open Product Decisions (Implementation Defaults)

| Decision | Implemented Default | Config Location |
|---|---|---|
| Multiple teams buy same question? | **No (room-wide lock & reveal)** — every team in a room shares the same 30 stage questions; once a team selects a question, it is locked and revealed live (without answer key) to every other team in that room | `DEFAULT_GAME_RULES` + `QuestionPurchaseModel` |
| How many teams can access a question at once in a room? | **Exactly 1 team per room** (`ACTIVE` room lock enforced by partial unique index `(sessionId, roomId)` where `status: 'ACTIVE'`) | `QuestionPurchaseModel` + `purchaseQuestion` |
| Question purchase pricing | **Player-chosen stake within stage range** (e.g. Easy: `100–5,000`), validated server-side against stage `[min, max]` and team wallet balance | `STAGE_CONFIG` + `purchaseQuestion` |
| Starting wallet | Room default (default `5000`), overridable per team by admin | `Room.defaultWalletBalance` |
| Lifeline usage | Once per lifeline per stage per team | `DEFAULT_GAME_RULES.lifelinesPerStage` |
| Combining lifelines | **Yes** (`50-50` + `EXTRA_TIME` allowed if both eligible; `SKIP` ends attempt immediately) | `DEFAULT_GAME_RULES.allowLifelineCombination` |
| Buy while active attempt exists? | **No** (max 1 active attempt per team) | Enforced in `purchaseQuestion` |
| On timer expiry | Attempt marked `EXPIRED`, purchase amount lost (`0` returned) | `expireOverdueAttempts` |
| Descriptive answers | Exact normalized match against `correctAnswer` / `acceptedAnswers` auto-grades; otherwise flagged `PENDING_REVIEW` for Event Handler | `evaluateAnswer` |
| Handler pause/resume | Allowed when `room.allowHandlerPause` is `true` (default `true`) | `Room.allowHandlerPause` |
| Reconnect policy | Restores existing active attempt and exact `deadlineAt`; supersedes older tab | `sockets/index.ts` |
| Ranking formula | Primary: Wallet Balance ↓; Ties: Correct ↓, Wrong ↑, Skipped ↑, Last Settlement ↑ | `compareLeaderboardEntries` |

## Economy & Reward Formulas

Let `W` = `purchaseAmount`. The purchase deducts `W` immediately at purchase time.

```text
Normal Profit P = W

Without lifelines:
  Correct  → return 2 × W            (net: +W)
  Wrong    → return 0                (net: -W)
  Expired  → return 0                (net: -W)
  Skip     → refund W                (net: 0)

50-50 Lifeline (eligible 4-option MCQ only):
  Profit multiplier = 0.5
  Correct  → return W + Math.round(W × 0.5)   (e.g., W=500 → 750, net +250)

Extra Time Lifeline (x ∈ [0, 100] integer seconds):
  Profit multiplier = 1 - (x / 100)
  Correct  → return W + Math.round(W × (1 - x / 100))
             (e.g., W=500, x=25 → 875, net +375; x=100 → 500, net 0)

Combined (50-50 AND Extra Time x):
  Profit multiplier = 0.5 × (1 - x / 100)
  Correct  → return W + Math.round(W × 0.5 × (1 - x / 100))
             (e.g., W=500, x=20 → 500 + 200 = 700, net +200)

Skip Lifeline:
  Immediately ends attempt as SKIPPED
  Refunds exact W once (even if 50-50 or Extra Time were previously used)
```

## Question Evaluation

- `MCQ`, `TRUE_FALSE`, `SCENARIO_BASED` (when options present), `LOGICAL_REASONING` (when options present), `IMAGE_BASED` (when options present): exact case-insensitive match against `correctAnswer` or `acceptedAnswers`.
- `NUMERICAL`: numeric comparison within tolerance `1e-6` (accepts commas stripped).
- `FILL_IN_BLANK` / `SHORT_ANSWER`: trimmed, lowercased, collapsed-whitespace match against `correctAnswer` or `acceptedAnswers`. If `requiresManualReview` is `true` OR it's a `SHORT_ANSWER` that didn't match an exact accepted answer (and length > 0), status becomes `PENDING_REVIEW` so the assigned Event Handler can approve/reject it manually.
