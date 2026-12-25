# SyncForge Synchronization Protocol

## 1. Overview
SyncForge implements a **push/pull, cursor-based, idempotent synchronization protocol**. WebSocket events serve only as low-latency wake-up hints; correctness and crash recovery rely exclusively on persistent operation journals and monotonic server sequences.

## 2. Protocol Sequence

```mermaid
sequenceDiagram
    participant Client as Client (IndexedDB + Journal)
    participant Server as SyncForge API
    participant DB as PostgreSQL

    Note over Client: Offline edit -> saved to IndexedDB + Journal (PENDING)
    Client->>Server: POST /api/v1/sync/push (batch of PENDING ops)
    Server->>DB: BEGIN TRANSACTION
    loop Each Operation
        Server->>DB: Check operations.operation_id (Idempotency)
        alt Already Processed
            Server-->>Server: Return prior ACK (duplicate=true)
        else New Operation
            Server->>DB: Field-level version check & apply/conflict
            Server->>DB: Assign nextval('server_sequence_seq')
        end
    end
    Server->>DB: COMMIT
    Server-->>Client: PushResponse (acks, currentServerSequence)
    Client->>Client: Mark ACKED/CONFLICT in IndexedDB

    Client->>Server: GET /api/v1/sync/pull?sinceSequence=N
    Server->>DB: Fetch ops > N, updated docs, open conflicts
    Server-->>Client: PullResponse (docs, ops, conflicts, currentServerSequence)
    Client->>Client: Persist docs & conflicts, then advance cursor to currentServerSequence
```

## 3. Safety Guarantees
1. **No Silent Data Loss:** Unacknowledged local operations remain `PENDING` or `FAILED` in IndexedDB until acknowledged by the server.
2. **Safe Cursor Advancement:** `syncCursors.lastServerSequence` is updated inside the same Dexie transaction *after* remote documents and conflicts are persisted.
3. **No Sync Loops:** `applyRemotePull` writes remote document states directly to `db.documents` with `dirty: false` without appending to `db.operations`.
4. **Crash Recovery:** On startup (`SyncEngine.init`), any operations left in `SYNCING` state from an interrupted tab close are reset to `PENDING`.
