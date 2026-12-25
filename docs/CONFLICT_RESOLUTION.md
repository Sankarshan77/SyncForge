# Conflict Resolution Engine

## 1. Field-Level Version Tracking
Rather than treating a document as an opaque blob or relying on Last-Write-Wins (LWW) timestamps, SyncForge tracks revisions per document (`documents.current_revision`) and per tracked field (`field_versions`: `title`, `description`, `content`).

## 2. Merge & Conflict Rules
Given an `UPDATE` operation with `baseRevision` and `modifiedFields`:

For each field `f` in `modifiedFields`:
1. Look up `field_versions(document_id, f).revision` (call it `fieldRev`).
2. **If `baseRevision >= fieldRev`:**
   - No other client modified field `f` since this client's `baseRevision`.
   - The change applies safely (`ACCEPTED` if `baseRevision == doc.currentRevision`, or `MERGED` if another field on the same document was concurrently updated).
3. **If `baseRevision < fieldRev`:**
   - Another client modified field `f` concurrently.
   - If the incoming value equals the current server value (convergent edit), no conflict is raised.
   - Otherwise, a `CONFLICT` record is created in `conflicts` (`status = OPEN`) preserving both `local_value` and `server_value`, and the server value is **not** overwritten.

## 3. Explicit Resolution Policies
Users resolve `OPEN` conflicts via `POST /api/v1/sync/conflicts/{conflictId}/resolve` using one of:
- `KEEP_LOCAL`: Applies the conflicting client's value.
- `KEEP_SERVER`: Retains the server's value.
- `MANUAL_MERGE`: Applies an explicit user-edited value.

Resolving a conflict increments `documents.current_revision`, updates `field_versions`, and appends a new `UPDATE` operation with a fresh `server_sequence` so all clients converge on their next `pull`.

## 4. Consistency Guarantees & Limitations
- **Guarantee:** Causal field-level updates are serialized by PostgreSQL transactions and `server_sequence_seq`; concurrent same-field edits are never silently lost.
- **Limitation:** Merge granularity is at the field level (`title`, `description`, `content`), not character-level CRDT/OT within a single text field.
