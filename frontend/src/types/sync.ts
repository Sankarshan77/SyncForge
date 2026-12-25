export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'VIEWER'
export type OperationType = 'CREATE' | 'UPDATE' | 'DELETE'
export type ServerOperationStatus = 'ACCEPTED' | 'MERGED' | 'CONFLICT' | 'REJECTED'
export type LocalOperationSyncStatus = 'PENDING' | 'SYNCING' | 'ACKED' | 'CONFLICT' | 'FAILED'
export type ConflictStatus = 'OPEN' | 'RESOLVED'
export type ConflictResolution = 'KEEP_LOCAL' | 'KEEP_SERVER' | 'MANUAL_MERGE'

export interface UserProfile {
  id: string
  name: string
  email: string
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  tokenType: string
  user: UserProfile
}

export interface Workspace {
  id: string
  name: string
  ownerId: string
  currentUserRole: WorkspaceRole
  createdAt: string
}

export interface WorkspaceMember {
  userId: string
  name: string
  email: string
  role: WorkspaceRole
}

export interface WorkspaceDetail extends Workspace {
  members: WorkspaceMember[]
}

export interface LocalDocument {
  id: string
  workspaceId: string
  title: string
  description: string
  content: string
  currentRevision: number
  deleted: boolean
  fieldRevisions: Record<string, number>
  dirty: boolean
  createdAt: string
  updatedAt: string
}

export interface LocalOperation {
  operationId: string
  clientId: string
  entityId: string
  workspaceId: string
  operationType: OperationType
  baseRevision: number
  modifiedFields: Record<string, string>
  syncStatus: LocalOperationSyncStatus
  retryCount: number
  lastError?: string
  serverSequence?: number
  createdAt: string
}

export interface SyncCursor {
  workspaceId: string
  lastServerSequence: number
  lastSyncAt: string | null
}

export interface ConflictRecord {
  id: string
  documentId: string
  documentTitle: string
  workspaceId: string
  fieldName: string
  localValue: string | null
  serverValue: string | null
  localOperationId: string
  serverOperationId: string | null
  baseRevision: number
  serverRevision: number
  status: ConflictStatus
  resolution: ConflictResolution | null
  resolvedValue: string | null
  resolvedBy: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface DeviceRecord {
  id: string
  clientId: string
  deviceName: string
  lastSeenAt: string
  createdAt: string
}

export interface OperationHistoryItem {
  id: string
  operationId: string
  clientId: string
  entityId: string
  workspaceId: string
  baseRevision: number
  operationType: OperationType
  payload: string
  status: ServerOperationStatus
  serverSequence: number | null
  errorMessage: string | null
  createdAt: string
  processedAt: string
}

export interface SyncStatusResponse {
  workspaceId: string
  totalDocuments: number
  connectedDevices: number
  totalOperations: number
  acceptedOperations: number
  mergedOperations: number
  conflictOperations: number
  rejectedOperations: number
  openConflicts: number
  currentServerSequence: number
  lastSyncAt: string | null
  recentActivity: OperationHistoryItem[]
}

export interface PushResponse {
  acks: Array<{
    operationId: string
    entityId: string
    status: ServerOperationStatus
    serverSequence: number | null
    newRevision: number
    duplicate: boolean
    conflictIds: string[]
    errorMessage: string | null
  }>
  currentServerSequence: number
  processedCount: number
  conflictCount: number
}

export interface PullResponse {
  workspaceId: string
  sinceSequence: number
  currentServerSequence: number
  operations: OperationHistoryItem[]
  documents: Array<{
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
  }>
  openConflicts: ConflictRecord[]
  syncedAt: string
}
