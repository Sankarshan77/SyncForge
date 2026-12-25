import type { SyncForgeDatabase } from '../../database/syncDb'
import type { LocalOperation, OperationType } from '../../types/sync'

export class OperationJournal {
  private readonly db: SyncForgeDatabase

  constructor(db: SyncForgeDatabase) {
    this.db = db
  }

  async append(params: {
    clientId: string
    entityId: string
    workspaceId: string
    operationType: OperationType
    baseRevision: number
    modifiedFields: Record<string, string>
    operationId?: string
  }): Promise<LocalOperation> {
    const op: LocalOperation = {
      operationId: params.operationId ?? crypto.randomUUID(),
      clientId: params.clientId,
      entityId: params.entityId,
      workspaceId: params.workspaceId,
      operationType: params.operationType,
      baseRevision: params.baseRevision,
      modifiedFields: params.modifiedFields,
      syncStatus: 'PENDING',
      retryCount: 0,
      createdAt: new Date().toISOString(),
    }
    await this.db.operations.put(op)
    return op
  }

  async getPending(workspaceId: string): Promise<LocalOperation[]> {
    const all = await this.db.operations
      .where('workspaceId')
      .equals(workspaceId)
      .toArray()
    return all
      .filter((op) => op.syncStatus === 'PENDING' || op.syncStatus === 'FAILED')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  async countPending(workspaceId: string): Promise<number> {
    const pending = await this.getPending(workspaceId)
    return pending.length
  }

  async markSyncing(operationIds: string[]): Promise<void> {
    await this.db.operations
      .where('operationId')
      .anyOf(operationIds)
      .modify({ syncStatus: 'SYNCING' })
  }

  async markAcked(operationId: string, serverSequence: number | null): Promise<void> {
    await this.db.operations.update(operationId, {
      syncStatus: 'ACKED',
      serverSequence: serverSequence ?? undefined,
      lastError: undefined,
    })
  }

  async markConflict(operationId: string, serverSequence: number | null): Promise<void> {
    await this.db.operations.update(operationId, {
      syncStatus: 'CONFLICT',
      serverSequence: serverSequence ?? undefined,
    })
  }

  async markFailed(operationId: string, errorMessage: string): Promise<void> {
    const existing = await this.db.operations.get(operationId)
    if (!existing) return
    await this.db.operations.update(operationId, {
      syncStatus: 'FAILED',
      retryCount: existing.retryCount + 1,
      lastError: errorMessage,
    })
  }

  async recoverInterrupted(): Promise<number> {
    return this.db.operations
      .where('syncStatus')
      .equals('SYNCING')
      .modify({ syncStatus: 'PENDING' })
  }

  async listRecent(workspaceId: string, limit = 50): Promise<LocalOperation[]> {
    const all = await this.db.operations
      .where('workspaceId')
      .equals(workspaceId)
      .toArray()
    return all
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
  }
}
