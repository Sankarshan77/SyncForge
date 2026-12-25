# SyncForge — Project Context

Last Updated: 2026-12-25

## 1. Current Architecture
SyncForge is a full-stack distributed offline-first synchronization platform:
- `backend/`: Java 21 + Spring Boot 3.4.5, PostgreSQL 16 + Flyway (`V1__init_schema.sql`), JJWT auth with refresh token rotation, workspace RBAC, idempotent push/pull sync engine, field-level conflict resolution engine, STOMP WebSocket event publisher, Actuator metrics, OpenAPI.
- `frontend/`: React + TypeScript + Vite + Tailwind CSS, Dexie.js IndexedDB (`SyncForgeDatabase` parameterized per client), `SyncEngine` (operation journal, local store, HTTP transport with simulated offline toggle, exponential backoff retry & crash recovery), full SaaS UI + `/lab` Multi-Device Sync Laboratory.
- `infrastructure/` & `.github/workflows/ci.yml`: Dockerfiles, `docker-compose.yml`, GitHub Actions CI.
- `scripts/benchmark-sync.mjs`: Reproducible concurrent push benchmark.

## 2. Completed Features
- [x] Phase 1: Monorepo, Spring Boot, React+TS, PostgreSQL+Flyway, Docker Compose
- [x] Phase 2: Auth, Workspaces RBAC, Documents, Devices, Testcontainers integration tests
- [x] Phase 3: IndexedDB (`Dexie.js`), Operation Journal, Client Identity
- [x] Phase 4: Push/Pull Sync Engine, Idempotency, Server Sequence Cursors, Retry & Recovery
- [x] Phase 5: Field-level Version Tracking, Auto-Merge, Same-Field Conflict Detection & Resolution
- [x] Phase 6: Dark SaaS UI (Overview, Workspaces, Documents, Devices, Conflicts, History, Settings)
- [x] Phase 7: Multi-Device Sync Lab (`/lab`) with isolated Client A & B IndexedDBs and 6 executable scenarios
- [x] Phase 8: WebSocket notifications + polling fallback, CI workflow, benchmark script, full docs

## 3. Test Status
- Backend: `.\mvnw.cmd test` — 6/6 passing (Unit + Testcontainers PostgreSQL 16 integration tests).
- Frontend: `npx vitest run` — 3/3 passing (`syncEngine.test.ts` with `fake-indexeddb`).
- Frontend Build: `npm run build` (`tsc && vite build`) — passing cleanly.
