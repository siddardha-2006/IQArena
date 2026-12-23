# Career Development Club --- Multiplayer Quiz Gaming Platform

A real-time, room-based quiz competition platform for the Career
Development Club. Teams compete by purchasing questions with virtual
currency, answering within stage-specific time limits, and using
strategic lifelines. Administrators manage the platform, while each room
has an independent event-handler interface and game session.

> **Project status:** Product specification and implementation
> blueprint. This README describes the intended system; it does not
> imply that the application has already been implemented.

------------------------------------------------------------------------

## Table of Contents

1.  [Project Overview](#project-overview)
2.  [Goals and Scope](#goals-and-scope)
3.  [Recommended Technology Stack](#recommended-technology-stack)
4.  [Platform Roles](#platform-roles)
5.  [Game Structure](#game-structure)
6.  [Core Game Rules](#core-game-rules)
7.  [Room and Multiplayer Model](#room-and-multiplayer-model)
8.  [Application Workflows](#application-workflows)
9.  [Functional Requirements](#functional-requirements)
10. [Real-Time Architecture](#real-time-architecture)
11. [Database Design](#database-design)
12. [API and Socket Event Design](#api-and-socket-event-design)
13. [Security and Fair-Play
    Requirements](#security-and-fair-play-requirements)
14. [UI/UX and Animation Direction](#uiux-and-animation-direction)
15. [Suggested Project Structure](#suggested-project-structure)
16. [Environment Configuration](#environment-configuration)
17. [Local Development Setup](#local-development-setup)
18. [Testing and Load Testing](#testing-and-load-testing)
19. [Deployment](#deployment)
20. [Implementation Roadmap](#implementation-roadmap)
21. [Open Product Decisions](#open-product-decisions)

------------------------------------------------------------------------

## Project Overview

The platform is a multiplayer quiz game with five progressive stages.
Each stage contains 30 questions, giving a total of **150 questions per
complete game**.

The application supports:

-   Up to **5 independent rooms**.
-   Up to **30 teams per room**.
-   One active player/browser session per team.
-   A dedicated event handler assigned to each room.
-   A central administrator who manages the platform.
-   The same master question bank across rooms, with an independently
    shuffled order for each room and stage.
-   A virtual wallet system for purchasing questions and awarding or
    deducting funds.
-   Three lifelines: 50-50, Extra Time, and Skip.
-   Real-time question reveal, answer submission, timer synchronization,
    wallet updates, and leaderboards.

### Primary design principle

The backend is authoritative. The browser displays the game and sends
player actions, but it must never decide wallet balances, correct
answers, deadlines, rewards, or whether an action is valid.

------------------------------------------------------------------------

## Goals and Scope

### Goals

1.  Deliver a fast and responsive multiplayer experience.
2.  Keep each room independent while using the same master question
    bank.
3.  Synchronize the team and event-handler screens in real time.
4.  Prevent duplicate purchases, duplicate rewards, and wallet
    inconsistencies.
5.  Provide an animated, polished gaming interface suitable for a live
    college event.
6.  Recover active sessions after refreshes or temporary network
    disconnections.
7.  Give administrators complete control over questions, teams, rooms,
    users, and game sessions.

### Initial capacity target

  Resource                        Target
  ----------------------------- --------
  Rooms                                5
  Teams per room                      30
  Team player connections            150
  Event handlers                       5
  Questions per stage                 30
  Stages                               5
  Questions per complete game        150

The system should be load-tested above the expected event capacity.
These figures are design targets, not a guarantee independent of hosting
resources and implementation quality.

------------------------------------------------------------------------

## Recommended Technology Stack

  -----------------------------------------------------------------------
  Layer                   Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                React + Vite +          Application interfaces
                          TypeScript              

  Styling                 Tailwind CSS            Responsive styling and
                                                  design system

  UI animation            Framer Motion           Page, card, modal, and
                                                  state transitions

  Advanced animation      GSAP                    Stage transitions and
                                                  cinematic effects

  Client state            Zustand                 Local UI and session
                                                  state

  Forms                   React Hook Form + Zod   Form handling and
                                                  validation

  Backend                 Node.js + Express +     REST APIs and business
                          TypeScript              logic

  Real-time               Socket.IO               Bidirectional live
                                                  communication

  Database                MongoDB                 Persistent application
                                                  data

  ODM                     Mongoose                MongoDB models and
                                                  validation

  Cache / coordination    Redis                   Socket adapter, cache,
                                                  and shared ephemeral
                                                  state

  Authentication          JWT in secure cookies   Authenticated sessions

  Password hashing        Argon2id or bcrypt      Password storage

  Testing                 Vitest, Supertest,      Unit, API, and browser
                          Playwright              testing

  Load testing            Artillery or k6         Concurrent-user and
                                                  Socket.IO testing

  Monitoring              Sentry + structured     Error and runtime
                          logs                    monitoring

  Frontend hosting        Vercel or equivalent    Static frontend
                                                  delivery

  Backend hosting         Render, Railway, or VPS Persistent Node.js and
                                                  WebSocket service

  Database hosting        MongoDB Atlas           Managed MongoDB

  Redis hosting           Managed Redis           Shared cache and
                                                  Socket.IO adapter
  -----------------------------------------------------------------------

### Why this stack?

-   **React + Vite** supports multiple role-based interfaces and fast
    frontend development.
-   **Node.js + Socket.IO** supports real-time communication between
    teams and room handlers.
-   **MongoDB** stores questions, users, sessions, answers, wallets, and
    audit records.
-   **Redis** supports multi-instance Socket.IO communication and
    short-lived shared data.
-   **Framer Motion + GSAP** provide polished interactions without
    making the whole interface dependent on heavy animation.

Redis is recommended for production architecture, particularly if more
than one backend instance is deployed. A single-instance development
environment can run without Redis initially.

------------------------------------------------------------------------

## Platform Roles

### 1. Super Admin

The administrator controls the complete platform.

Capabilities:

-   Create, edit, activate, deactivate, and close rooms.
-   Create teams and assign them to rooms.
-   Create event-handler accounts and assign one handler to each room.
-   Create, edit, archive, and organize questions.
-   Upload or reference question images.
-   Configure stages, purchase prices, and Trick or Treat question
    durations.
-   Configure initial team wallet balances.
-   Start, pause, resume, and end room sessions.
-   View all rooms and their current status.
-   View wallet transactions and audit logs.
-   View room-wise and overall leaderboards.
-   Export team, answer, and transaction reports.

### 2. Event Handler

Each room has its own event-handler account.

Capabilities:

-   Access only the assigned room.
-   View connected teams and room status.
-   Start, pause, resume, and end the room game, subject to admin
    permissions.
-   Monitor the current stage and question.
-   See which team purchased a question.
-   See the revealed question and synchronized timer.
-   Monitor lifeline activation.
-   View submitted answers and evaluation results.
-   Manually evaluate descriptive answers.
-   View the room leaderboard.
-   Report or resolve technical issues using authorized controls.

An event handler must not be able to access or modify another room.

### 3. Team

Each team has one account and one active player session.

Capabilities:

-   Log in using team credentials.
-   Enter the assigned room.
-   View its wallet balance and game status.
-   Browse available questions in the currently active stage.
-   Purchase a question.
-   View the question after a successful purchase.
-   Activate eligible lifelines within the allowed time.
-   Submit an answer before the deadline.
-   View the result and wallet update.
-   View its transaction history and leaderboard position.
-   Reconnect to an active session after a network interruption.

------------------------------------------------------------------------

## Game Structure

The game consists of five stages. Every stage contains 30 questions.

  Stage   Difficulty          Standard answer time
  ------- ---------------- -----------------------
  1       Easy                          45 seconds
  2       Medium                        60 seconds
  3       Hard                          75 seconds
  4       Very Hard                     90 seconds
  5       Trick or Treat     Per-question duration

### Stage rules

-   Each room has an independent game session.
-   The question bank is shared across rooms.
-   Every room receives its own shuffled question order for each stage.
-   The shuffled order is generated when the room session is prepared
    and then persisted.
-   Do not reshuffle a stage after teams have started purchasing
    questions.
-   A room can be at a different stage from another room.
-   A room's timer and game state must not affect any other room.

### Question types

The question engine should support:

  Type                Answer format
  ------------------- ------------------------------------
  Multiple Choice     Four options
  True / False        Two options
  Fill in the Blank   Text
  Numerical           Number
  Short Answer        Text
  Image-Based         Image with supported answer format
  Scenario-Based      MCQ or text
  Logical Reasoning   MCQ or numerical

Each question should support:

-   Stage and difficulty.
-   Question text.
-   Optional image URL.
-   Question type.
-   Options, where applicable.
-   Correct answer or accepted answer set.
-   Explanation shown after evaluation, if configured.
-   Purchase amount.
-   Optional custom duration for Trick or Treat.
-   Lifeline eligibility.
-   Status and version metadata.

Correct answers must remain private to the backend and must never be
included in a team-facing question payload.

------------------------------------------------------------------------

## Core Game Rules

### 1. Question purchasing

Recommended transaction sequence:

1.  A team selects an available question in the active stage.
2.  The frontend sends a purchase request with a unique idempotency key.
3.  The backend checks authentication, room membership, stage status,
    question availability, wallet balance, and purchase eligibility.
4.  The backend atomically records the purchase and deducts the purchase
    amount.
5.  The backend creates the active question attempt and its deadline.
6.  The question is revealed to the purchasing team and the assigned
    event handler.
7.  The countdown begins using a server-generated deadline.
8.  The team submits an answer or uses an eligible lifeline.
9.  The backend evaluates the result and settles the wallet transaction.

**Recommended default:** A question is independently purchasable by each
team. Purchasing a question should mark it as purchased for that team,
not globally for the room. This product rule should be confirmed before
implementation.

A team must not be able to purchase the same question twice in the same
room session unless an explicit replay rule is introduced.

### 2. Wallet and reward model

Every team has a virtual wallet.

Let:

-   `W` = amount paid to purchase the question.
-   `P` = normal profit, initially assumed equal to `W`.
-   `R` = final return.

Under the proposed 2x reward rule:

``` text
Normal successful return = 2 × W
Wrong answer             = 0 additional return
Skip                     = W refunded
```

The purchase amount is already deducted at purchase time. Therefore, a
wrong answer means the team loses the amount already paid.

Example:

  Outcome                  Purchase   Additional settlement   Net change
  ---------------------- ---------- ----------------------- ------------
  Correct, no lifeline          500          1,000 returned         +500
  Wrong answer                  500              0 returned         -500
  Skip                          500            500 refunded            0

All amounts are virtual game credits unless the event explicitly defines
another unit. No real-money payment processing is part of this
specification.

### 3. 50-50 lifeline

-   Available only for eligible multiple-choice questions with four
    valid options.
-   Removes two incorrect options from the team's displayed choices.
-   The team receives 50% of the normal profit when it answers
    correctly.
-   The purchase amount is still returned as part of the final
    settlement.

Assuming the normal profit equals the purchase amount:

``` text
Normal profit       = W
50-50 profit        = 50% × W
Final successful return = W + (0.5 × W)
```

Example with a purchase of 500:

-   Purchase amount: 500
-   Reduced profit: 250
-   Final return on a correct answer: 750
-   Net gain: 250

The two removed options must be selected by the backend. The full
correct answer must not be exposed to the client.

### 4. Extra Time lifeline

-   The team may request between 0 and 100 additional seconds.
-   Every additional second reduces the potential profit by one
    percentage point.
-   The timer is extended by the selected number of seconds.
-   The penalty is applied only to profit, not to the returned purchase
    amount.
-   The backend validates the selected value and records it.

Let `x` be the number of extra seconds:

``` text
Profit retained = W × (1 - x / 100)
Final successful return = W + Profit retained
```

Examples:

    Extra seconds   Profit retained   Final return when W = 500
  --------------- ----------------- ---------------------------
                0              100%                       1,000
               10               90%                         950
               25               75%                         875
               50               50%                         750
               75               25%                         625
              100                0%                         500

The backend must define whether extra time can be selected only once per
question and whether it can be combined with 50-50. The recommended
initial rule is one activation of each eligible lifeline per question,
with the combination policy explicitly configured.

### 5. Skip lifeline

-   The team may skip an active purchased question before the deadline.
-   The purchase amount is refunded.
-   No profit is awarded.
-   The team cannot answer that question after skipping.
-   The attempt is marked as skipped.
-   The refund must be processed exactly once.

### 6. Lifeline availability

A suggested initial policy is once per lifeline per stage per team. This
is a configurable game rule and must be confirmed before launch.

Lifeline activation must be accepted by the server before the active
question deadline. The UI must not assume that a click succeeded until
the server acknowledges it.

### 7. Timer rules

The server creates and owns the deadline.

``` text
Easy       = 45 seconds
Medium     = 60 seconds
Hard       = 75 seconds
Very Hard  = 90 seconds
Trick/Treat = question-specific duration
```

For Trick or Treat, the configured duration for the purchased question
is used.

-   The timer starts when the backend successfully creates and reveals
    the active attempt.
-   The team and event handler receive the same `deadlineAt` timestamp.
-   The frontend calculates the visible countdown from the deadline.
-   The backend checks the server time when accepting an answer or
    lifeline.
-   A client-side timer reaching zero is not sufficient to determine the
    result.
-   A late answer must be rejected by the backend.
-   Reconnection must restore the existing deadline, not create a new
    timer.
-   Only an authorized event-handler action may pause or resume a timer,
    if that feature is enabled.

------------------------------------------------------------------------

## Room and Multiplayer Model

Each room has an independent game session.

Example:

  Property         Room 1                   Room 2
  ---------------- ------------------------ ------------------------
  Question bank    Same master bank         Same master bank
  Question order   Independently shuffled   Independently shuffled
  Current stage    Medium                   Easy
  Timer            Independent              Independent
  Wallets          Room 1 teams             Room 2 teams
  Event handler    Handler 1                Handler 2
  Leaderboard      Room 1                   Room 2

### Isolation requirements

-   A team can only join its assigned room.
-   A handler can only control the assigned room.
-   A socket connection must be authorized before joining a Socket.IO
    room.
-   Room-specific events must never be broadcast to all connected users.
-   A team must not receive another team's private question attempt or
    wallet data.
-   Each room session must have independent stage, timer, question
    order, and status.

### Suggested Socket.IO room naming

``` text
room:<roomId>
room:<roomId>:handler
room:<roomId>:team:<teamId>
```

The server determines room membership from the authenticated session.
Never trust a client-provided room ID or role without checking
authorization.

------------------------------------------------------------------------

## Application Workflows

### Admin workflow

1.  Admin logs in.
2.  Admin creates rooms.
3.  Admin creates teams and assigns them to rooms.
4.  Admin creates or imports the 150-question bank.
5.  Admin configures purchase values and game rules.
6.  Admin creates event-handler accounts.
7.  Admin assigns one handler to each room.
8.  Admin sets initial wallet balances.
9.  Admin prepares and activates room sessions.
10. Admin monitors rooms, results, and reports.

### Event-handler workflow

1.  Handler logs in.
2.  Handler enters the assigned room dashboard.
3.  Handler checks team connectivity and room readiness.
4.  Handler starts the room when authorized.
5.  Handler monitors the active stage and question attempts.
6.  Handler sees each question reveal and countdown in real time.
7.  Handler monitors answer submissions and evaluations.
8.  Handler advances or closes the game according to permissions.

### Team workflow

1.  Team logs in.
2.  Team enters its assigned room.
3.  Team waits for the room game to start.
4.  Team views the active stage and available questions.
5.  Team selects a question and purchases it.
6.  The backend deducts the purchase amount.
7.  The question is revealed to the team and event handler.
8.  The team answers or activates a lifeline within the allowed time.
9.  The backend evaluates the answer.
10. The backend settles the wallet.
11. The team sees the result and updated balance.
12. The team continues with another available question.

------------------------------------------------------------------------

## Functional Requirements

### Authentication and access control

-   Role-based authentication for Admin, Event Handler, and Team.
-   Secure password hashing.
-   Secure session handling.
-   Logout and session revocation.
-   One active team player session per team, with a defined reconnect
    policy.
-   Room-scoped authorization for handlers and teams.

### Admin dashboard

-   Platform overview.
-   Room creation and management.
-   Team creation and management.
-   Event-handler assignment.
-   Question bank management.
-   Bulk question import.
-   Stage and game-rule configuration.
-   Wallet initialization and authorized adjustments.
-   Session controls.
-   Reports, leaderboards, and audit logs.

### Team interface

-   Team identity and logo.
-   Room and stage status.
-   Wallet balance.
-   Question selection grid.
-   Question purchase confirmation.
-   Active question view.
-   Answer input.
-   Lifeline controls.
-   Countdown timer.
-   Result and reward animation.
-   Transaction history.
-   Leaderboard.

### Event-handler interface

-   Room overview.
-   Team list and connection status.
-   Current stage and game status.
-   Active question attempt.
-   Question and timer view.
-   Lifeline activity.
-   Answer evaluation.
-   Descriptive answer review.
-   Pause/resume controls, if authorized.
-   Room leaderboard.
-   Event and technical activity log.

### Leaderboards

Provide:

-   Room-wise leaderboard.
-   Overall leaderboard across rooms, if the event requires it.
-   Current wallet balance.
-   Correct and incorrect answer counts.
-   Questions attempted and skipped.
-   Optional accuracy and participation metrics.

The ranking formula must be configured and documented. If wallet balance
is the primary ranking metric, define tie-breakers such as correct
answers, fewer incorrect answers, or completion time.

------------------------------------------------------------------------

## Real-Time Architecture

Socket.IO is used for live gameplay communication. REST APIs are used
for authentication, administration, question management, reports, and
other request/response operations.

### Example event names

  -----------------------------------------------------------------------
  Event                   Direction               Purpose
  ----------------------- ----------------------- -----------------------
  `room:join`             Client → Server         Request authorized room
                                                  entry

  `room:state`            Server → Client         Send current room state

  `team:presence`         Server → Room           Update team connection
                                                  status

  `game:start`            Client → Server         Authorized game start
                                                  request

  `game:status`           Server → Room           Broadcast status change

  `stage:change`          Server → Room           Broadcast stage change

  `question:purchase`     Client → Server         Purchase request

  `question:revealed`     Server → Team + Handler Reveal purchased
                                                  question

  `timer:started`         Server → Team + Handler Send deadline

  `lifeline:activate`     Client → Server         Activate a lifeline

  `lifeline:updated`      Server → Team + Handler Confirm lifeline result

  `answer:submit`         Client → Server         Submit answer

  `answer:evaluated`      Server → Team + Handler Send evaluation

  `wallet:updated`        Server → Team           Send authoritative
                                                  wallet balance

  `leaderboard:updated`   Server → Room           Refresh room
                                                  leaderboard

  `session:recovered`     Server → Client         Restore session after
                                                  reconnect
  -----------------------------------------------------------------------

### Event payload principles

-   Include an event ID or request ID where appropriate.
-   Use a unique idempotency key for purchase and settlement requests.
-   Include room and session identifiers in server-generated messages.
-   Do not send secrets, password hashes, or correct answers to clients.
-   Send only the data required by the recipient.
-   Validate every client payload on the server.
-   Acknowledge commands only after the relevant operation succeeds or
    fails.

### Timer synchronization

The backend should store a deadline such as:

``` json
{
  "attemptId": "attempt_id",
  "startedAt": "2026-12-22T12:00:00.000Z",
  "deadlineAt": "2026-12-22T12:01:00.000Z",
  "durationSeconds": 60
}
```

The frontend renders the countdown from `deadlineAt`. It should not
decrement an independent timer and treat that value as authoritative.

------------------------------------------------------------------------

## Database Design

Suggested MongoDB collections:

  Collection            Purpose
  --------------------- -------------------------------------
  `users`               Login accounts and roles
  `teams`               Team profiles and room assignment
  `rooms`               Room configuration
  `questions`           Master question bank
  `gameSessions`        Independent room game sessions
  `roomQuestions`       Per-session shuffled question order
  `wallets`             Current team wallet balances
  `transactions`        Immutable wallet ledger
  `questionPurchases`   Purchase and attempt records
  `answers`             Submitted answers and evaluations
  `lifelineUsage`       Lifeline activations
  `auditLogs`           Administrative and handler actions

### Important model relationships

``` text
User
 ├── Admin
 ├── Event Handler └── assignedRoomId
 └── Team Account └── teamId

Room
 ├── assignedHandlerId
 ├── teams[]
 └── activeGameSessionId

GameSession
 ├── roomId
 ├── currentStage
 ├── status
 ├── roomQuestions[]
 └── activeAttemptId

Team
 ├── roomId
 └── walletId

Wallet
 ├── teamId
 └── balance

QuestionPurchase
 ├── sessionId
 ├── roomId
 ├── teamId
 ├── questionId
 ├── status
 └── attemptId
```

### Suggested schema fields

#### User

``` text
_id
username
passwordHash
role: ADMIN | HANDLER | TEAM
teamId? 
assignedRoomId?
isActive
createdAt
updatedAt
```

#### Room

``` text
_id
name
code
status: CREATED | READY | RUNNING | PAUSED | COMPLETED
assignedHandlerId
createdAt
updatedAt
```

#### Team

``` text
_id
name
members[]
logoUrl?
roomId
userId
isActive
createdAt
updatedAt
```

#### Question

``` text
_id
stage: EASY | MEDIUM | HARD | VERY_HARD | TRICK_OR_TREAT
type
text
imageUrl?
options[]
correctAnswer
acceptedAnswers[]
explanation?
purchaseAmount
durationSeconds?
lifelines
isActive
createdAt
updatedAt
```

For production, protect answer fields using separate backend-only
projections or a separate answer document/collection. Do not rely only
on frontend hiding.

#### GameSession

``` text
_id
roomId
status
currentStage
stageStartedAt?
questionOrderVersion
activeAttemptId?
startedAt?
completedAt?
createdAt
updatedAt
```

#### Wallet

``` text
_id
teamId
sessionId
balance
version
updatedAt
```

#### Transaction

``` text
_id
walletId
teamId
sessionId
attemptId?
type: PURCHASE | REFUND | REWARD | LOSS | ADMIN_ADJUSTMENT
amount
balanceBefore
balanceAfter
idempotencyKey
description
createdAt
```

Transactions should be append-only. Corrections should use compensating
transactions rather than editing or deleting historical ledger entries.

#### QuestionPurchase / Attempt

``` text
_id
sessionId
roomId
teamId
questionId
purchaseAmount
status: ACTIVE | ANSWERED_CORRECT | ANSWERED_WRONG | SKIPPED | EXPIRED
startedAt
deadlineAt
submittedAt?
answer?
isCorrect?
lifelinesUsed[]
settledAt?
createdAt
updatedAt
```

### Index recommendations

Create indexes for common lookups:

-   `users.username` --- unique.
-   `teams.roomId`.
-   `rooms.code` --- unique.
-   `questions.stage`.
-   `gameSessions.roomId`.
-   `roomQuestions.sessionId + stage + order`.
-   `wallets.teamId + sessionId` --- unique.
-   `transactions.walletId + createdAt`.
-   `questionPurchases.sessionId + teamId + questionId`.
-   `questionPurchases.teamId + status`.

Use MongoDB transactions for wallet purchase and settlement operations.
A MongoDB replica set is required for multi-document transactions.

------------------------------------------------------------------------

## Security and Fair-Play Requirements

### Server authority

The backend must be the only authority for:

-   Wallet balance.
-   Purchase eligibility.
-   Correct answers.
-   Answer deadlines.
-   Lifeline eligibility.
-   Reward calculations.
-   Refunds and deductions.
-   Stage and room state.

### Transaction safety

-   Use MongoDB transactions for wallet and purchase updates.
-   Use unique idempotency keys for purchase and settlement requests.
-   Prevent two simultaneous requests from purchasing the same
    team-question pair.
-   Enforce a unique constraint or equivalent concurrency-safe rule.
-   Never trust a client-supplied wallet balance or reward amount.
-   Record every balance-changing action in the transaction ledger.
-   Ensure a question attempt can only be settled once.

### Authentication and authorization

-   Hash passwords using Argon2id or bcrypt.
-   Prefer secure, HTTP-only, same-site cookies for browser sessions.
-   Apply role-based and room-scoped access checks on every protected
    endpoint.
-   Validate WebSocket handshakes and event permissions.
-   Rate-limit login and sensitive endpoints.
-   Validate and sanitize all inputs.
-   Restrict image uploads by file type and size if uploads are
    supported.
-   Use HTTPS in production.
-   Keep secrets in environment variables, never in source control.

### Anti-cheating

-   Never expose correct answers before evaluation.
-   Do not allow clients to modify deadlines.
-   Reject late submissions on the server.
-   Prevent duplicate submissions and repeated settlements.
-   Restrict one active team session according to the configured policy.
-   Log suspicious reconnects and repeated invalid requests.
-   Keep an audit trail of handler and admin actions.

------------------------------------------------------------------------

## UI/UX and Animation Direction

The platform should look and feel like a premium esports or live
game-show experience, not a conventional quiz form.

### Visual direction

Recommended dark theme:

  Token        Color       Usage
  ------------ ----------- ------------------
  Background   `#080B12`   Main background
  Surface      `#101827`   Cards and panels
  Primary      `#2563EB`   Main actions
  Accent       `#22D3EE`   Highlights
  Purple       `#8B5CF6`   Special effects
  Success      `#22C55E`   Correct answer
  Danger       `#EF4444`   Wrong answer
  Text         `#F8FAFC`   Main text
  Muted        `#94A3B8`   Secondary text

### Interface design

**Admin dashboard**

-   Dark sidebar navigation.
-   Overview cards for rooms, teams, and active games.
-   Data tables with search, filtering, and pagination.
-   Question editor with preview.
-   Room and handler management.

**Event-handler dashboard**

-   Large room status indicator.
-   Current stage and question panel.
-   Team activity and connection list.
-   Prominent countdown.
-   Answer evaluation controls.
-   Room leaderboard.

**Team game interface**

-   Team identity and wallet balance.
-   Stage progression indicator.
-   Grid of question cards.
-   Purchase confirmation modal.
-   Large question display.
-   Four-option answer layout where applicable.
-   Clearly visible countdown.
-   Lifeline controls.
-   Result and wallet animation.

### Animation guidelines

Use Framer Motion for:

-   Page transitions.
-   Card hover and selection.
-   Question reveal.
-   Modal transitions.
-   Wallet balance changes.
-   Leaderboard updates.
-   Lifeline activation feedback.

Use GSAP for:

-   Stage transition sequences.
-   Countdown emphasis.
-   Level unlock animations.
-   Victory and reward sequences.
-   Special Trick or Treat effects.

Use CSS for lightweight hover, focus, glow, and loading effects.

### Performance rules for animation

-   Animate `transform` and `opacity` where possible.
-   Avoid expensive continuous blur and shadow animations.
-   Respect `prefers-reduced-motion`.
-   Do not delay gameplay actions for decorative animations.
-   Keep countdown and answer interactions responsive.
-   Lazy-load nonessential media.
-   Avoid loading large animation libraries on every route when code
    splitting can reduce initial bundle size.

------------------------------------------------------------------------

## Suggested Project Structure

A monorepo keeps shared types and validation contracts consistent.

``` text
cdc-gaming-platform/
│
├── apps/
│   ├── web/
│   │   ├── public/
│   │   └── src/
│   │       ├── app/
│   │       ├── assets/
│   │       ├── components/
│   │       ├── features/
│   │       │   ├── auth/
│   │       │   ├── admin/
│   │       │   ├── handler/
│   │       │   ├── team/
│   │       │   ├── game/
│   │       │   ├── wallet/
│   │       │   └── leaderboard/
│   │       ├── hooks/
│   │       ├── layouts/
│   │       ├── lib/
│   │       ├── routes/
│   │       ├── stores/
│   │       ├── styles/
│   │       └── main.tsx
│   │
│   └── server/
│       └── src/
│           ├── config/
│           ├── controllers/
│           ├── middleware/
│           ├── models/
│           ├── modules/
│           │   ├── auth/
│           │   ├── rooms/
│           │   ├── teams/
│           │   ├── questions/
│           │   ├── sessions/
│           │   ├── purchases/
│           │   ├── wallet/
│           │   ├── lifelines/
│           │   ├── answers/
│           │   └── leaderboard/
│           ├── services/
│           ├── sockets/
│           ├── utils/
│           ├── app.ts
│           └── server.ts
│
├── packages/
│   └── shared/
│       └── src/
│           ├── constants/
│           ├── types/
│           ├── schemas/
│           └── index.ts
│
├── tests/
│   ├── integration/
│   ├── e2e/
│   └── load/
│
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── tsconfig.base.json
```

------------------------------------------------------------------------

## Environment Configuration

Create environment files locally. Do not commit real secrets.

### Server `.env`

``` env
NODE_ENV=development
PORT=5000

MONGODB_URI=mongodb://127.0.0.1:27017/cdc_gaming
REDIS_URL=redis://127.0.0.1:6379

JWT_ACCESS_SECRET=replace_with_a_long_random_secret
JWT_REFRESH_SECRET=replace_with_another_long_random_secret
CLIENT_ORIGIN=http://localhost:5173

COOKIE_SECURE=false
LOG_LEVEL=debug
```

### Web `.env`

``` env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

Only public configuration should use the `VITE_` prefix. Never put
database credentials, JWT secrets, or private API keys in frontend
environment variables.

------------------------------------------------------------------------

## Local Development Setup

### Prerequisites

Install:

-   Node.js LTS.
-   npm.
-   MongoDB locally or a MongoDB Atlas cluster.
-   Redis locally or a managed Redis instance.
-   Git.

### 1. Clone the repository

``` bash
git clone <your-repository-url>
cd cdc-gaming-platform
```

### 2. Install dependencies

The exact commands depend on the selected workspace setup. For an npm
workspaces monorepo:

``` bash
npm install
```

### 3. Configure environment variables

Create the server and web environment files using the examples above.
Update database, Redis, and origin values for your local environment.

### 4. Start MongoDB and Redis

Ensure both services are running and reachable using the configured
connection strings.

### 5. Run development servers

Example workspace scripts:

``` bash
npm run dev
```

The intended local addresses are:

``` text
Frontend: http://localhost:5173
Backend:  http://localhost:5000
API:      http://localhost:5000/api
```

The scripts must be added to the root and workspace `package.json` files
during implementation.

------------------------------------------------------------------------

## Testing and Load Testing

Testing must cover gameplay correctness, room isolation, transaction
safety, reconnect behavior, and simultaneous users.

### Unit tests

Test:

-   Reward calculations.
-   50-50 profit reduction.
-   Extra Time profit reduction.
-   Skip refunds.
-   Stage durations.
-   Question eligibility.
-   Answer evaluation.
-   Ranking and tie-break rules.

### Integration tests

Test:

-   Team purchase with sufficient balance.
-   Purchase rejection with insufficient balance.
-   Duplicate purchase prevention.
-   Concurrent purchase requests.
-   Correct-answer settlement.
-   Wrong-answer settlement.
-   Skip refund exactly once.
-   Lifeline activation and rejection.
-   Answer submission before and after deadline.
-   Room and role authorization.

### End-to-end tests

Test the complete flow using separate browser contexts:

1.  Admin creates a room and team.
2.  Admin assigns a handler.
3.  Team logs in.
4.  Handler logs in.
5.  Admin starts the room.
6.  Team purchases a question.
7.  Both interfaces receive the reveal.
8.  Team activates a lifeline or submits an answer.
9.  Both interfaces receive the result.
10. Wallet and leaderboard update correctly.

### Load testing

Target at least:

-   150 concurrent team connections.
-   5 event-handler connections.
-   Additional admin and monitoring connections.
-   Simultaneous question purchases.
-   Reconnect bursts after a simulated network interruption.

Use Artillery or k6. Measure:

-   Socket connection success rate.
-   Event acknowledgement latency.
-   API response time.
-   Database transaction failures.
-   Duplicate transaction count.
-   CPU and memory usage.
-   Redis and MongoDB latency.

A practical target is low-latency room events under normal event load,
but the final service-level target should be established after testing
on the actual hosting configuration.

------------------------------------------------------------------------

## Deployment

### Frontend

Deploy the React application to Vercel or an equivalent static frontend
host.

Configure:

-   Production API URL.
-   Production Socket.IO URL.
-   SPA route fallback.
-   Secure production origin.

### Backend

Deploy the Node.js server to a host that supports persistent WebSocket
connections.

Configure:

-   HTTPS.
-   WebSocket upgrade support.
-   CORS allowlist.
-   Production environment variables.
-   Health checks.
-   Graceful shutdown.
-   Structured logging.

### Database and Redis

-   Use MongoDB Atlas or an appropriately managed MongoDB replica set.
-   Use managed Redis for production.
-   Configure backups and access restrictions.
-   Keep database and Redis credentials private.
-   Use a Socket.IO Redis adapter when horizontally scaling the backend.

### Scaling notes

A single well-configured Node.js instance should be sufficient for an
initial 150-team deployment in many cases, but this must be verified by
load testing. If multiple instances are required, configure the
Socket.IO Redis adapter and appropriate load-balancer behavior for
WebSocket connections.

------------------------------------------------------------------------

## Implementation Roadmap

### Phase 1 --- Foundation

-   Set up monorepo and TypeScript.
-   Configure React, Express, MongoDB, and authentication.
-   Implement roles and protected routes.
-   Establish shared types and validation schemas.

### Phase 2 --- Admin management

-   Build admin dashboard.
-   Implement room CRUD.
-   Implement team CRUD and assignment.
-   Implement event-handler accounts.
-   Implement question CRUD and bulk import.

### Phase 3 --- Game session engine

-   Create room-specific game sessions.
-   Implement stage progression.
-   Generate and persist shuffled question orders.
-   Implement room isolation.
-   Implement game start, pause, resume, and completion.

### Phase 4 --- Wallet and purchasing

-   Implement wallet and immutable transaction ledger.
-   Implement atomic question purchase.
-   Implement duplicate-request protection.
-   Implement reward, loss, and refund settlement.

### Phase 5 --- Real-time gameplay

-   Implement authenticated Socket.IO connections.
-   Implement room and team channels.
-   Implement question reveal.
-   Implement server-authoritative timers.
-   Implement answer submission and evaluation.
-   Implement reconnect and state recovery.

### Phase 6 --- Lifelines

-   Implement 50-50.
-   Implement Extra Time.
-   Implement Skip.
-   Implement lifeline usage policies and validation.

### Phase 7 --- Interfaces and polish

-   Complete team interface.
-   Complete event-handler interface.
-   Complete leaderboard.
-   Add Framer Motion and GSAP animations.
-   Add responsive layouts and accessibility support.

### Phase 8 --- Quality and launch

-   Unit, integration, and end-to-end tests.
-   Security review.
-   Load testing.
-   Event-day rehearsal.
-   Production deployment and monitoring.

------------------------------------------------------------------------

## Open Product Decisions

The following rules should be confirmed before final implementation.
Sensible defaults are suggested, but these are not silently treated as
finalized requirements.

  -----------------------------------------------------------------------
  Decision                            Suggested default
  ----------------------------------- -----------------------------------
  Can multiple teams buy the same     Yes, independently
  question?                           

  Starting wallet                     Admin configures per team or
                                      applies a room default

  Lifeline usage                      Once per lifeline per stage per
                                      team

  Can lifelines be combined?          Yes, if each is eligible; define
                                      calculation order

  Can a team buy another question     No
  while one is active?                

  What happens when time expires?     Attempt expires and purchase is
                                      lost

  Can descriptive answers be          Handler manually evaluates
  auto-marked?                        

  Can a handler pause a timer?        Only if admin enables the
                                      permission

  Can a team reconnect?               Yes, restore the same active
                                      attempt and deadline

  Overall winner                      Define whether wallet balance or
                                      another score is primary
  -----------------------------------------------------------------------

### Important calculation clarification

The proposed 2x reward and lifeline calculations assume:

-   Purchase amount is returned on a correct answer.
-   Normal profit equals the purchase amount.
-   50-50 reduces profit by 50%.
-   Extra Time reduces profit by one percentage point per extra second.
-   Skip returns only the purchase amount.
-   A wrong or expired attempt returns nothing.

These rules should be approved by the event organizers before the wallet
engine is finalized.

------------------------------------------------------------------------

## Definition of Done

The platform is ready for an event rehearsal when:

-   Admin can configure all five rooms, teams, handlers, and questions.
-   Each room can run independently.
-   Each room has its own persisted shuffled question order.
-   Teams can purchase questions without duplicate or negative-balance
    errors.
-   Team and handler screens receive the same question reveal.
-   Timers remain consistent after refresh and reconnect.
-   All three lifelines work according to configured rules.
-   Correct, wrong, skipped, and expired attempts settle exactly once.
-   Room and overall leaderboards show the configured ranking.
-   Unauthorized users cannot access other rooms or roles.
-   The application passes the agreed concurrent-user load test.
-   The event team has rehearsed the complete game workflow.

------------------------------------------------------------------------

## License and Ownership

This project is intended for the Career Development Club. Add the club's
approved license, ownership notice, and contributor information before
public distribution.
