import type { SyncForgeDatabase } from '../database/syncDb'
import type { ConflictRecord, ConflictResolution, LocalDocument, LocalOperation } from '../types/sync'
import { OperationJournal } from './journal/operationJournal'
import { LocalDocumentStore, type ClientIdentity } from './persistence/localStore'
import { computeBackoffMs, isRetryableError, MAX_SYNC_RETRIES } from './recovery/retryPolicy'
import { OfflineTransportError, type SyncTransport } from './transport/httpTransport'

export type EngineStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'conflict'

export interface SyncLogEntry {
  id: string
  timestamp: string
  level: 'info' | 'warn' | 'error' | 'success'
  message: string
}

export interface SyncEngineSnapshot {
  status: EngineStatus
  online: boolean
  clientId: string
  deviceName: string
  pendingCount: number
  openConflictCount: number
  lastServerSequence: number
  lastSyncAt: string | null
  lastError: string | null
  logs: SyncLogEntry[]
}

export class SyncEngine {
  readonly db: SyncForgeDatabase
  readonly journal: OperationJournal
  readonly store: LocalDocumentStore
  readonly transport: SyncTransport

  private identity: ClientIdentity | null = null
  private syncInFlight: Promise<void> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private listeners = new Set<(snap: SyncEngineSnapshot) => void>()
  private snapshot: SyncEngineSnapshot = {
    status: 'idle',
    online: true,
    clientId: '',
    deviceName: 'SyncForge Client',
    pendingCount: 0,
    openConflictCount: 0,
    lastServerSequence: 0,
    lastSyncAt: null,
    lastError: null,
    logs: [],
  }

  constructor(db: SyncForgeDatabase, transport: SyncTransport, defaultDeviceName = 'Web Browser') {
    this.db = db
    this.journal = new OperationJournal(db)
    this.store = new LocalDocumentStore(db, this.journal)
    this.transport = transport
    this.snapshot.deviceName = defaultDeviceName
    this.snapshot.online = transport.isOnline()
  }

  async init(workspaceId?: string): Promise<ClientIdentity> {
    this.identity = await this.store.ensureClientIdentity(this.snapshot.deviceName)
    const recovered = await this.journal.recoverInterrupted()
    if (recovered > 0) {
      this.addLog('warn', `Recovered ${recovered} interrupted operation(s) back to PENDING`)
    }
    this.snapshot.clientId = this.identity.clientId
    this.snapshot.deviceName = this.identity.deviceName
    if (workspaceId) {
      await this.refreshMetrics(workspaceId)
    }
    this.emit()
    return this.identity
  }

  subscribe(listener: (snap: SyncEngineSnapshot) => void): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshot())
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot(): SyncEngineSnapshot {
    return { ...this.snapshot, logs: [...this.snapshot.logs] }
  }

  setOnline(online: boolean, workspaceId?: string): void {
    this.transport.setSimulatedOnline(online)
    this.snapshot.online = this.transport.isOnline()
    this.snapshot.status = this.snapshot.online ? 'idle' : 'offline'
    this.addLog(online ? 'info' : 'warn', online ? 'Network connectivity restored' : 'Client disconnected (offline mode)')
    this.emit()
    if (online && workspaceId) {
      void this.syncNow(workspaceId)
    }
  }

  async createDocument(
    workspaceId: string,
    title: string,
    description = '',
    content = '',
    autoSync = true
  ): Promise<LocalDocument> {
    const id = this.identity ?? (await this.init(workspaceId))
    const { document } = await this.store.createLocalDocument({
      clientId: id.clientId,
      workspaceId,
      title,
      description,
      content,
    })
    this.addLog('info', `Local CREATE queued for "${title}"`)
    await this.refreshMetrics(workspaceId)
    if (autoSync && this.transport.isOnline()) {
      void this.syncNow(workspaceId)
    }
    return document
  }

  async updateDocument(
    workspaceId: string,
    documentId: string,
    changes: Partial<Pick<LocalDocument, 'title' | 'description' | 'content'>>,
    autoSync = true
  ): Promise<LocalDocument> {
    const id = this.identity ?? (await this.init(workspaceId))
    const { document } = await this.store.updateLocalDocument({
      clientId: id.clientId,
      documentId,
      changes,
    })
    this.addLog('info', `Local UPDATE queued for "${document.title}" (baseRev=${document.currentRevision})`)
    await this.refreshMetrics(workspaceId)
    if (autoSync && this.transport.isOnline()) {
      void this.syncNow(workspaceId)
    }
    return document
  }

  async deleteDocument(workspaceId: string, documentId: string, autoSync = true): Promise<void> {
    const id = this.identity ?? (await this.init(workspaceId))
    await this.store.deleteLocalDocument({ clientId: id.clientId, documentId })
    this.addLog('info', `Local DELETE queued for ${documentId.slice(0, 8)}`)
    await this.refreshMetrics(workspaceId)
    if (autoSync && this.transport.isOnline()) {
      void this.syncNow(workspaceId)
    }
  }

  async resolveConflict(
    workspaceId: string,
    conflictId: string,
    resolution: ConflictResolution,
    resolvedValue?: string
  ): Promise<ConflictRecord> {
    const resolved = await this.transport.resolveConflict(conflictId, resolution, resolvedValue)
    this.addLog('success', `Conflict ${conflictId.slice(0, 8)} resolved (${resolution})`)
    await this.syncNow(workspaceId)
    return resolved
  }

  async syncNow(workspaceId: string): Promise<void> {
    if (this.syncInFlight) {
      return this.syncInFlight
    }
    this.syncInFlight = this.executeSync(workspaceId).finally(() => {
      this.syncInFlight = null
    })
    return this.syncInFlight
  }

  private async executeSync(workspaceId: string): Promise<void> {
    const identity = this.identity ?? (await this.init(workspaceId))

    if (!this.transport.isOnline()) {
      this.snapshot.online = false
      this.snapshot.status = 'offline'
      await this.refreshMetrics(workspaceId)
      return
    }

    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }

    this.snapshot.online = true
    this.snapshot.status = 'syncing'
    this.snapshot.lastError = null
    this.emit()

    try {
      const pending = (await this.journal.getPending(workspaceId)).filter(
        (op) => op.retryCount < MAX_SYNC_RETRIES
      )

      if (pending.length > 0) {
        const opIds = pending.map((op) => op.operationId)
        await this.journal.markSyncing(opIds)
        this.addLog('info', `Pushing ${pending.length} pending operation(s)...`)

        try {
          const pushRes = await this.transport.push({
            clientId: identity.clientId,
            workspaceId,
            deviceName: identity.deviceName,
            operations: pending.map((op) => ({
              operationId: op.operationId,
              entityId: op.entityId,
              operationType: op.operationType,
              baseRevision: op.baseRevision,
              modifiedFields: op.modifiedFields,
              createdAt: op.createdAt,
            })),
          })

          for (const ack of pushRes.acks) {
            if (ack.status === 'CONFLICT') {
              await this.journal.markConflict(ack.operationId, ack.serverSequence)
              await this.db.documents.update(ack.entityId, { dirty: false })
              this.addLog('warn', `Conflict detected on ${ack.entityId.slice(0, 8)}`)
            } else if (ack.status === 'REJECTED') {
              await this.journal.markFailed(ack.operationId, ack.errorMessage ?? 'Rejected by server')
              this.addLog('error', `Operation rejected: ${ack.errorMessage ?? 'Unknown'}`)
            } else {
              await this.journal.markAcked(ack.operationId, ack.serverSequence)
              await this.db.documents.update(ack.entityId, {
                dirty: false,
                currentRevision: ack.newRevision,
              })
              const label = ack.duplicate ? 'Duplicate ACK (idempotent)' : ack.status
              this.addLog('success', `${label}: op=${ack.operationId.slice(0, 8)} seq=${ack.serverSequence ?? '-'}`)
            }
          }
        } catch (pushErr) {
          const msg = pushErr instanceof Error ? pushErr.message : 'Push failed'
          for (const op of pending) {
            await this.journal.markFailed(op.operationId, msg)
          }
          throw pushErr
        }
      }

      const sinceSeq = await this.store.getCursor(workspaceId)
      const pullRes = await this.transport.pull(workspaceId, identity.clientId, sinceSeq)
      await this.store.applyRemotePull(pullRes)

      if (pullRes.operations.length > 0) {
        this.addLog('info', `Pulled ${pullRes.operations.length} remote operation(s) (seq -> ${pullRes.currentServerSequence})`)
      }

      await this.refreshMetrics(workspaceId)
      this.snapshot.status = this.snapshot.openConflictCount > 0 ? 'conflict' : 'idle'
      this.emit()
    } catch (err) {
      if (err instanceof OfflineTransportError) {
        this.snapshot.online = false
        this.snapshot.status = 'offline'
        this.addLog('warn', 'Sync skipped: client is offline')
      } else {
        const msg = err instanceof Error ? err.message : 'Sync failed'
        this.snapshot.status = 'error'
        this.snapshot.lastError = msg
        this.addLog('error', `Sync error: ${msg}`)
        if (isRetryableError(err)) {
          const pending = await this.journal.getPending(workspaceId)
          const maxRetry = pending.reduce((m, op) => Math.max(m, op.retryCount), 0)
          if (maxRetry < MAX_SYNC_RETRIES) {
            const delay = computeBackoffMs(maxRetry)
            this.addLog('warn', `Scheduling retry in ${delay}ms`)
            this.retryTimer = setTimeout(() => {
              void this.syncNow(workspaceId)
            }, delay)
          }
        }
      }
      await this.refreshMetrics(workspaceId)
      this.emit()
    }
  }

  async refreshMetrics(workspaceId: string): Promise<void> {
    const [pendingCount, openConflicts, cursor] = await Promise.all([
      this.journal.countPending(workspaceId),
      this.db.conflicts
        .where('workspaceId')
        .equals(workspaceId)
        .filter((c) => c.status === 'OPEN')
        .count(),
      this.db.syncCursors.get(workspaceId),
    ])
    this.snapshot.pendingCount = pendingCount
    this.snapshot.openConflictCount = openConflicts
    this.snapshot.lastServerSequence = cursor?.lastServerSequence ?? 0
    this.snapshot.lastSyncAt = cursor?.lastSyncAt ?? null
    this.emit()
  }

  async listRecentOperations(workspaceId: string): Promise<LocalOperation[]> {
    return this.journal.listRecent(workspaceId)
  }

  private addLog(level: SyncLogEntry['level'], message: string): void {
    const entry: SyncLogEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level,
      message,
    }
    this.snapshot.logs = [entry, ...this.snapshot.logs].slice(0, 60)
  }

  private emit(): void {
    const snap = this.getSnapshot()
    this.listeners.forEach((fn) => fn(snap))
  }
}
