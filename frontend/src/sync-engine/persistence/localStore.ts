import type { SyncForgeDatabase } from '../../database/syncDb'
import type { LocalDocument, LocalOperation, PullResponse } from '../../types/sync'
import { OperationJournal } from '../journal/operationJournal'

export interface ClientIdentity {
  clientId: string
  deviceName: string
}

export class LocalDocumentStore {
  private readonly db: SyncForgeDatabase
  private readonly journal: OperationJournal

  constructor(db: SyncForgeDatabase, journal: OperationJournal) {
    this.db = db
    this.journal = journal
  }

  async ensureClientIdentity(defaultDeviceName: string): Promise<ClientIdentity> {
    const existingId = await this.db.clientMeta.get('clientId')
    const existingName = await this.db.clientMeta.get('deviceName')
    if (existingId?.value) {
      return {
        clientId: existingId.value,
        deviceName: existingName?.value ?? defaultDeviceName,
      }
    }
    const clientId = crypto.randomUUID()
    await this.db.clientMeta.bulkPut([
      { key: 'clientId', value: clientId },
      { key: 'deviceName', value: defaultDeviceName },
    ])
    return { clientId, deviceName: defaultDeviceName }
  }

  async listDocuments(workspaceId: string): Promise<LocalDocument[]> {
    const docs = await this.db.documents
      .where('workspaceId')
      .equals(workspaceId)
      .toArray()
    return docs
      .filter((d) => !d.deleted)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async getDocument(documentId: string): Promise<LocalDocument | undefined> {
    return this.db.documents.get(documentId)
  }

  async createLocalDocument(params: {
    clientId: string
    workspaceId: string
    title: string
    description?: string
    content?: string
    documentId?: string
  }): Promise<{ document: LocalDocument; operation: LocalOperation }> {
    const now = new Date().toISOString()
    const id = params.documentId ?? crypto.randomUUID()
    const doc: LocalDocument = {
      id,
      workspaceId: params.workspaceId,
      title: params.title,
      description: params.description ?? '',
      content: params.content ?? '',
      currentRevision: 0,
      deleted: false,
      fieldRevisions: { title: 0, description: 0, content: 0 },
      dirty: true,
      createdAt: now,
      updatedAt: now,
    }

    let createdOp!: LocalOperation
    await this.db.transaction('rw', this.db.documents, this.db.operations, async () => {
      await this.db.documents.put(doc)
      createdOp = await this.journal.append({
        clientId: params.clientId,
        entityId: id,
        workspaceId: params.workspaceId,
        operationType: 'CREATE',
        baseRevision: 0,
        modifiedFields: {
          title: doc.title,
          description: doc.description,
          content: doc.content,
        },
      })
    })
    return { document: doc, operation: createdOp }
  }

  async updateLocalDocument(params: {
    clientId: string
    documentId: string
    changes: Partial<Pick<LocalDocument, 'title' | 'description' | 'content'>>
  }): Promise<{ document: LocalDocument; operation: LocalOperation }> {
    let updatedDoc!: LocalDocument
    let createdOp!: LocalOperation

    await this.db.transaction('rw', this.db.documents, this.db.operations, async () => {
      const existing = await this.db.documents.get(params.documentId)
      if (!existing) {
        throw new Error(`Document ${params.documentId} not found in local IndexedDB`)
      }

      const modifiedFields: Record<string, string> = {}
      if (params.changes.title !== undefined && params.changes.title !== existing.title) {
        modifiedFields.title = params.changes.title
      }
      if (params.changes.description !== undefined && params.changes.description !== existing.description) {
        modifiedFields.description = params.changes.description
      }
      if (params.changes.content !== undefined && params.changes.content !== existing.content) {
        modifiedFields.content = params.changes.content
      }

      if (Object.keys(modifiedFields).length === 0) {
        updatedDoc = existing
        return
      }

      updatedDoc = {
        ...existing,
        ...params.changes,
        dirty: true,
        updatedAt: new Date().toISOString(),
      }
      await this.db.documents.put(updatedDoc)

      createdOp = await this.journal.append({
        clientId: params.clientId,
        entityId: existing.id,
        workspaceId: existing.workspaceId,
        operationType: 'UPDATE',
        baseRevision: existing.currentRevision,
        modifiedFields,
      })
    })

    return { document: updatedDoc, operation: createdOp }
  }

  async deleteLocalDocument(params: {
    clientId: string
    documentId: string
  }): Promise<void> {
    await this.db.transaction('rw', this.db.documents, this.db.operations, async () => {
      const existing = await this.db.documents.get(params.documentId)
      if (!existing) return

      await this.db.documents.update(params.documentId, {
        deleted: true,
        dirty: true,
        updatedAt: new Date().toISOString(),
      })

      await this.journal.append({
        clientId: params.clientId,
        entityId: existing.id,
        workspaceId: existing.workspaceId,
        operationType: 'DELETE',
        baseRevision: existing.currentRevision,
        modifiedFields: {},
      })
    })
  }

  async getCursor(workspaceId: string): Promise<number> {
    const cursor = await this.db.syncCursors.get(workspaceId)
    return cursor?.lastServerSequence ?? 0
  }

  async applyRemotePull(pull: PullResponse): Promise<void> {
    const pendingOps = await this.journal.getPending(pull.workspaceId)
    const dirtyEntityIds = new Set(pendingOps.map((op) => op.entityId))

    await this.db.transaction(
      'rw',
      this.db.documents,
      this.db.conflicts,
      this.db.syncCursors,
      async () => {
        for (const remoteDoc of pull.documents) {
          // Never overwrite a document that still has unacknowledged local operations
          if (dirtyEntityIds.has(remoteDoc.id)) {
            continue
          }
          await this.db.documents.put({
            id: remoteDoc.id,
            workspaceId: remoteDoc.workspaceId,
            title: remoteDoc.title,
            description: remoteDoc.description,
            content: remoteDoc.content,
            currentRevision: remoteDoc.currentRevision,
            deleted: remoteDoc.deleted,
            fieldRevisions: remoteDoc.fieldRevisions ?? {},
            dirty: false,
            createdAt: remoteDoc.createdAt,
            updatedAt: remoteDoc.updatedAt,
          })
        }

        // Refresh open conflicts for this workspace
        const existingConflicts = await this.db.conflicts
          .where('workspaceId')
          .equals(pull.workspaceId)
          .toArray()
        if (existingConflicts.length > 0) {
          await this.db.conflicts.bulkDelete(existingConflicts.map((c) => c.id))
        }
        if (pull.openConflicts.length > 0) {
          await this.db.conflicts.bulkPut(pull.openConflicts)
        }

        // Advance cursor only after documents and conflicts are safely persisted
        await this.db.syncCursors.put({
          workspaceId: pull.workspaceId,
          lastServerSequence: pull.currentServerSequence,
          lastSyncAt: pull.syncedAt,
        })
      }
    )
  }
}
