import { describe, it, expect, beforeEach } from 'vitest'
import { SyncForgeDatabase } from '../../database/syncDb'
import { SyncEngine } from '../SyncEngine'
import type { SyncTransport, PushRequestPayload } from '../transport/httpTransport'
import type { ConflictRecord, ConflictResolution, PullResponse, PushResponse } from '../../types/sync'

function createMockTransport() {
  let online = true
  let shouldFailPush = false
  let serverSeq = 0
  const pushedBatches: PushRequestPayload[] = []
  const serverDocs = new Map<string, {
    id: string
    workspaceId: string
    title: string
    description: string
    content: string
    currentRevision: number
    deleted: boolean
    fieldRevisions: Record<string, number>
    createdAt: string
    updatedAt: string
  }>()

  const transport: SyncTransport = {
    isOnline: () => online,
    setSimulatedOnline: (v: boolean) => {
      online = v
    },
    async push(payload: PushRequestPayload): Promise<PushResponse> {
      if (!online) throw new Error('Offline')
      if (shouldFailPush) throw new Error('Simulated 503 network failure')
      pushedBatches.push(payload)
      const acks = payload.operations.map((op) => {
        serverSeq += 1
        const existing = serverDocs.get(op.entityId)
        const nextRev = (existing?.currentRevision ?? 0) + 1
        serverDocs.set(op.entityId, {
          id: op.entityId,
          workspaceId: payload.workspaceId,
          title: op.modifiedFields.title ?? existing?.title ?? '',
          description: op.modifiedFields.description ?? existing?.description ?? '',
          content: op.modifiedFields.content ?? existing?.content ?? '',
          currentRevision: nextRev,
          deleted: op.operationType === 'DELETE',
          fieldRevisions: { title: nextRev, description: nextRev, content: nextRev },
          createdAt: op.createdAt,
          updatedAt: new Date().toISOString(),
        })
        return {
          operationId: op.operationId,
          entityId: op.entityId,
          status: 'ACCEPTED' as const,
          serverSequence: serverSeq,
          newRevision: nextRev,
          duplicate: false,
          conflictIds: [],
          errorMessage: null,
        }
      })
      return { acks, currentServerSequence: serverSeq, processedCount: acks.length, conflictCount: 0 }
    },
    async pull(workspaceId: string, _clientId: string, sinceSequence: number): Promise<PullResponse> {
      if (!online) throw new Error('Offline')
      return {
        workspaceId,
        sinceSequence,
        currentServerSequence: serverSeq,
        operations: [],
        documents: Array.from(serverDocs.values()),
        openConflicts: [],
        syncedAt: new Date().toISOString(),
      }
    },
    async resolveConflict(
      _conflictId: string,
      _resolution: ConflictResolution,
      _resolvedValue?: string
    ): Promise<ConflictRecord> {
      throw new Error('Not needed in mock')
    },
  }

  return {
    transport,
    pushedBatches,
    setShouldFailPush: (v: boolean) => {
      shouldFailPush = v
    },
  }
}

describe('SyncEngine (Local-First + Journal + Recovery)', () => {
  const wsId = '11111111-1111-1111-1111-111111111111'
  let dbName: string

  beforeEach(() => {
    dbName = `syncforge_test_${crypto.randomUUID()}`
  })

  it('persists offline edits in IndexedDB and syncs when reconnected', async () => {
    const db = new SyncForgeDatabase(dbName)
    const mock = createMockTransport()
    const engine = new SyncEngine(db, mock.transport, 'Test Device')
    await engine.init(wsId)

    engine.setOnline(false, wsId)
    const doc = await engine.createDocument(wsId, 'Offline Doc', 'Initial desc', 'Body', true)
    await engine.updateDocument(wsId, doc.id, { title: 'Offline Doc Edited' }, true)

    // Verify persisted in IndexedDB
    const localDocs = await engine.store.listDocuments(wsId)
    expect(localDocs).toHaveLength(1)
    expect(localDocs[0].title).toBe('Offline Doc Edited')
    expect(localDocs[0].dirty).toBe(true)

    const pending = await engine.journal.getPending(wsId)
    expect(pending).toHaveLength(2)
    expect(mock.pushedBatches).toHaveLength(0)

    // Reconnect and sync
    engine.setOnline(true, wsId)
    await engine.syncNow(wsId)

    const pendingAfter = await engine.journal.getPending(wsId)
    expect(pendingAfter).toHaveLength(0)
    expect(engine.getSnapshot().lastServerSequence).toBe(2)

    const syncedDoc = await engine.store.getDocument(doc.id)
    expect(syncedDoc?.dirty).toBe(false)
    expect(syncedDoc?.currentRevision).toBe(2)
  })

  it('recovers interrupted SYNCING operations after simulated refresh', async () => {
    const db1 = new SyncForgeDatabase(dbName)
    const mock = createMockTransport()
    const engine1 = new SyncEngine(db1, mock.transport, 'Test Device')
    const id1 = await engine1.init(wsId)

    const doc = await engine1.createDocument(wsId, 'Crash Test', '', '', false)
    const pending = await engine1.journal.getPending(wsId)
    await engine1.journal.markSyncing([pending[0].operationId])

    // Simulate browser reload with new engine instance on same IndexedDB
    const db2 = new SyncForgeDatabase(dbName)
    const engine2 = new SyncEngine(db2, mock.transport, 'Test Device')
    const id2 = await engine2.init(wsId)

    expect(id2.clientId).toBe(id1.clientId)
    const recoveredPending = await engine2.journal.getPending(wsId)
    expect(recoveredPending).toHaveLength(1)
    expect(recoveredPending[0].syncStatus).toBe('PENDING')

    await engine2.syncNow(wsId)
    const syncedDoc = await engine2.store.getDocument(doc.id)
    expect(syncedDoc?.currentRevision).toBe(1)
  })

  it('never discards pending operations on network failure', async () => {
    const db = new SyncForgeDatabase(dbName)
    const mock = createMockTransport()
    mock.setShouldFailPush(true)
    const engine = new SyncEngine(db, mock.transport, 'Test Device')
    await engine.init(wsId)

    await engine.createDocument(wsId, 'Resilient Doc', '', '', false)
    await engine.syncNow(wsId)

    expect(engine.getSnapshot().status).toBe('error')
    const pending = await engine.journal.getPending(wsId)
    expect(pending).toHaveLength(1)
    expect(pending[0].syncStatus).toBe('FAILED')
    expect(pending[0].retryCount).toBe(1)
  })
})
