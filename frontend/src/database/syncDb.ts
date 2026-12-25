import Dexie, { type Table } from 'dexie'
import type {
  ConflictRecord,
  LocalDocument,
  LocalOperation,
  SyncCursor,
} from '../types/sync'

export interface ClientMetaRecord {
  key: string
  value: string
}

/**
 * Persistent browser-side IndexedDB database powered by Dexie.
 * Parameterized by database name so the primary app and Sync Lab simulators
 * (Client A & Client B) each maintain completely isolated local storage.
 */
export class SyncForgeDatabase extends Dexie {
  documents!: Table<LocalDocument, string>
  operations!: Table<LocalOperation, string>
  syncCursors!: Table<SyncCursor, string>
  conflicts!: Table<ConflictRecord, string>
  clientMeta!: Table<ClientMetaRecord, string>

  constructor(dbName = 'syncforge_main') {
    super(dbName)
    this.version(1).stores({
      documents: 'id, workspaceId, currentRevision, deleted, updatedAt',
      operations: 'operationId, clientId, entityId, workspaceId, syncStatus, createdAt',
      syncCursors: 'workspaceId',
      conflicts: 'id, workspaceId, documentId, status, createdAt',
      clientMeta: 'key',
    })
  }
}

export const mainDb = new SyncForgeDatabase('syncforge_main')
