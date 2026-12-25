# SyncForge

**Reliable Data Synchronization, Even When the Network Isn't.**

SyncForge is a production-style, distributed, offline-first data synchronization engine and collaborative workspace application. Multiple clients can independently edit documents while offline using persistent browser-side storage (IndexedDB) and an append-only operation journal, then reliably converge to a consistent server-confirmed state via an idempotent push/pull protocol with field-level conflict detection.

---

## Key Features
- **Local-First Persistence:** Immediate reads and writes to IndexedDB (`Dexie.js`), surviving browser refreshes and offline sessions.
- **Operation Journal & Idempotency:** Client-generated UUID `operationId`s enforced by PostgreSQL `UNIQUE` constraints prevent duplicate mutations on network retries.
- **Push/Pull Sync Protocol:** Monotonic server-controlled `server_sequence` cursors (`sync_sessions`) ensure ordered delivery and crash-safe recovery.
- **Field-Level Conflict Resolution:** Non-overlapping concurrent edits (e.g., Client A edits `title`, Client B edits `description`) merge automatically; same-field concurrent edits are flagged as explicit `OPEN` conflicts for `KEEP_LOCAL`, `KEEP_SERVER`, or `MANUAL_MERGE` resolution.
- **Multi-Device Sync Laboratory (`/lab`):** Built-in dual-client simulator (`Client A` & `Client B`) with isolated IndexedDB databases, independent network toggles, and one-click distributed failure scenarios running against the real backend.
- **Real-Time Notifications:** STOMP-over-WebSocket workspace broadcasts with automatic polling fallback.

## Architecture

```mermaid
flowchart LR
    A["Client A (IndexedDB + SyncEngine)"] <-->|"HTTP Push/Pull"| API["Spring Boot 3.4 API + JWT"]
    B["Client B (IndexedDB + SyncEngine)"] <-->|"HTTP Push/Pull"| API
    API --> CONF["Field-Level Conflict Engine"]
    API --> PG[("PostgreSQL 16 + Flyway")]
    CONF --> PG
    API -.->|"WebSocket Hints"| A
    API -.->|"WebSocket Hints"| B
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SYNC_PROTOCOL.md](docs/SYNC_PROTOCOL.md), and [docs/CONFLICT_RESOLUTION.md](docs/CONFLICT_RESOLUTION.md) for deep dives.

## Tech Stack
- **Backend:** Java 21, Spring Boot 3.4.5, Spring Security (JWT + Refresh Token Rotation), Spring Data JPA, Spring WebSocket, PostgreSQL 16, Flyway, Spring Boot Actuator, Springdoc OpenAPI.
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Dexie.js (IndexedDB), TanStack Query, Zustand, React Router, Recharts, Lucide Icons.
- **Testing & Infra:** JUnit 5, Testcontainers (PostgreSQL), Vitest, `fake-indexeddb`, Docker, Docker Compose, GitHub Actions.

## Local Development

### 1. Start PostgreSQL
```bash
docker compose up -d postgres
```

### 2. Run Backend
```bash
cd backend
./mvnw spring-boot:run
```
API & Swagger UI: `http://localhost:8080/swagger-ui.html`

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Docker Compose (Full Stack)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8080`

## Testing
- **Backend:** `cd backend && ./mvnw test`
- **Frontend:** `cd frontend && npx vitest run`

## Benchmarking
With the backend running:
```bash
node scripts/benchmark-sync.mjs http://localhost:8080/api/v1 5 20
```

## Known Limitations
- Merge granularity is field-level (`title`, `description`, `content`) rather than character-level CRDT/OT.
- Rate limiting (`RateLimitFilter`) is currently in-memory per backend instance.

## Future Improvements
- Redis-backed distributed rate limiting and multi-instance WebSocket pub/sub.
- Character-level CRDT (Yjs/Automerge) for simultaneous rich-text editing within `content`.
- End-to-end Playwright dual-context test suite in CI.
