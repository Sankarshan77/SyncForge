# SyncForge Architecture

## 1. Overview
SyncForge is a distributed, offline-first data synchronization engine built for collaborative workspaces. It allows multiple clients to edit documents offline using persistent local storage (IndexedDB) and an explicit operation journal, then reliably converge to a consistent server-confirmed state using a push/pull synchronization protocol with field-level conflict detection.

## 2. High-Level Architecture

```mermaid
flowchart LR
    subgraph ClientA["Client A (Browser / Device A)"]
        UI_A["React UI + Editor"]
        SE_A["Sync Engine (Push/Pull/Retry)"]
        IDB_A[("IndexedDB (Dexie.js)")]
        UI_A --> IDB_A
        UI_A --> SE_A
        SE_A <--> IDB_A
    end

    subgraph ClientB["Client B (Browser / Device B)"]
        UI_B["React UI + Editor"]
        SE_B["Sync Engine (Push/Pull/Retry)"]
        IDB_B[("IndexedDB (Dexie.js)")]
        UI_B --> IDB_B
        UI_B --> SE_B
        SE_B <--> IDB_B
    end

    subgraph Server["SyncForge Backend (Spring Boot 3.4)"]
        API["REST API + JWT Security"]
        WS["WebSocket Broker (STOMP)"]
        SYNC["Sync & Idempotency Service"]
        CONF["Field-Level Conflict Engine"]
        PG[("PostgreSQL + Flyway")]
        API --> SYNC
        SYNC --> CONF
        SYNC --> PG
        CONF --> PG
        SYNC --> WS
    end

    SE_A <-->|"HTTP Push/Pull"| API
    SE_B <-->|"HTTP Push/Pull"| API
    WS -.->|"Change Notifications"| SE_A
    WS -.->|"Change Notifications"| SE_B
```

## 3. Core Architectural Decisions

### Why IndexedDB instead of `localStorage`?
- `localStorage` is synchronous (blocks the main thread), limited to ~5-10 MB, and only stores strings.
- **IndexedDB** (via Dexie.js) is asynchronous, transactional, supports structured indexes on `workspaceId`, `entityId`, `status`, and `createdAt`, and persists reliably across browser restarts and offline periods.

### Why an Operation Journal?
- Saving only the latest snapshot of a document loses intent and makes merging impossible.
- An append-only **Operation Journal** records every local mutation (`operationId`, `clientId`, `entityId`, `baseRevision`, `modifiedFields`, `payload`, `createdAt`) so operations can be retried idempotently, ordered deterministically, and compared against server field versions.

### Why Idempotency?
- Networks fail mid-request: a client may send a `POST /sync/push` batch, the server commits it, and the response drops before reaching the client.
- By assigning a client-generated UUID (`operationId`) enforced by a `UNIQUE` constraint in PostgreSQL (`operations.operation_id`), retries never duplicate mutations.

### Why Timestamps Alone Cannot Guarantee Consistency
- Client clocks can drift, be skewed by timezones, or be manipulated. Last-Write-Wins (LWW) based on client timestamps silently drops concurrent edits.
- SyncForge uses **server-controlled monotonic `server_sequence`** and **per-document / per-field revision numbers** (`field_versions`) to establish causal ordering and detect true concurrency.

### WebSockets as Hints, Pull as Truth
- WebSockets (`DOCUMENT_UPDATED`, `CONFLICT_DETECTED`, `SYNC_COMPLETED`) provide low-latency notifications when clients are online, but WebSocket frames can be missed during disconnects.
- **Pull synchronization** (`GET /api/v1/sync/pull?sinceSequence=...`) is the authoritative recovery mechanism, using persisted cursors (`sync_sessions.last_server_sequence`).
