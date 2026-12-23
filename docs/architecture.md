# Architecture Guide

## Monorepo Layout

- `packages/shared` (`@cdc/shared`): Constants, TypeScript types, Zod schemas, economy/lifeline calculators, answer evaluators, and ranking comparators. Zero runtime Node/browser-specific dependencies.
- `apps/server` (`@cdc/server`): Express REST API + Socket.IO server + Mongoose models + services + optional Redis adapter + dev seed runner.
- `apps/web` (`@cdc/web`): React 18 + Vite + TypeScript + Tailwind CSS + Zustand + React Hook Form + Zod + Framer Motion + GSAP + Socket.IO client.
- `tests/`: Automated unit, integration, and future e2e/load tests.

## Request & Real-Time Flow

```text
Browser (React + Zustand)
   │
   ├── HTTP (cookies: cdc_access) ──► Express REST API
   │                                    ├── Auth & RBAC Middleware
   │                                    ├── Zod Validation
   │                                    ├── Services (MongoDB + Ledger)
   │                                    └── Socket.IO Broadcasts
   │
   └── WebSocket (withCredentials) ──► Socket.IO Server
                                        ├── Cookie JWT Handshake Auth
                                        ├── Optional Redis Adapter
                                        └── Scoped Rooms:
                                              room:<roomId>
                                              room:<roomId>:handler
                                              room:<roomId>:team:<teamId>
```

## Authentication & Session Security

- Passwords are hashed with `bcryptjs` (configurable cost; swap to `argon2id` in hardened Linux deployments if desired).
- Login issues an HTTP-only `SameSite=Lax` cookie (`cdc_access`) signed with `JWT_ACCESS_SECRET` (plus optional `cdc_refresh` or explicit logout revocation).
- Both Express middleware and Socket.IO handshake middleware verify the JWT and reload the active user record from MongoDB so deactivated accounts or reassigned rooms take effect immediately.
- One active player socket session per team (`TEAM` role): when a new socket connects for the same `teamId`, the server disconnects/supersedes the previous socket with `session:superseded` and restores the current active attempt and `deadlineAt` via `session:recovered`.

## Runtime Modes

- **External MongoDB (Production / Staging):** Set `MONGODB_URI` to a MongoDB Atlas replica set or local replica set. Multi-document transactions protect wallet purchases and settlements.
- **In-Memory MongoDB Replica Set (Zero-Config Local Dev):** Set `USE_MEMORY_DB=true` in `apps/server/.env`. On boot, `mongodb-memory-server` starts a real single-node replica set (`MongoMemoryReplSet`) so real Mongoose transactions work out of the box, and seeds sample rooms, users, and 150 questions automatically.
- **Redis Adapter (Optional):** If `REDIS_URL` is configured, Socket.IO attaches `@socket.io/redis-adapter` for multi-instance horizontal scaling. Otherwise it runs cleanly in single-instance mode.

## Server-Authoritative Timer Loop

- When a team purchases a question, the backend computes `startedAt = now` and `deadlineAt = now + durationSeconds * 1000`.
- When a handler pauses a room, `pausedAt` is stored on the `GameSession`. On resume, `pausedDurationMs` is added to every active attempt's `deadlineAt` in that room so teams never lose time during a pause.
- A periodic expiration sweep (every 1s on the server) checks `ACTIVE` attempts whose `deadlineAt <= now` in non-paused sessions, marks them `EXPIRED` atomically, records the loss audit/event, and notifies the team and handler via Socket.IO.
- On every answer submit or lifeline request, the server checks `now <= attempt.deadlineAt` directly regardless of whether the sweep has fired yet.
