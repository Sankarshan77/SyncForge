import type {
  ConflictRecord,
  ConflictResolution,
  PullResponse,
  PushResponse,
} from '../../types/sync'

export interface PushRequestPayload {
  clientId: string
  workspaceId: string
  deviceName?: string
  operations: Array<{
    operationId: string
    entityId: string
    operationType: 'CREATE' | 'UPDATE' | 'DELETE'
    baseRevision: number
    modifiedFields: Record<string, string>
    createdAt: string
  }>
}

export interface SyncTransport {
  isOnline(): boolean
  setSimulatedOnline(online: boolean): void
  push(payload: PushRequestPayload): Promise<PushResponse>
  pull(workspaceId: string, clientId: string, sinceSequence: number): Promise<PullResponse>
  resolveConflict(
    conflictId: string,
    resolution: ConflictResolution,
    resolvedValue?: string
  ): Promise<ConflictRecord>
}

export class OfflineTransportError extends Error {
  constructor(message = 'Client transport is offline') {
    super(message)
    this.name = 'OfflineTransportError'
  }
}

export class HttpSyncTransport implements SyncTransport {
  private simulatedOnline = true
  private readonly baseUrl: string
  private readonly getAccessToken: () => string | null
  private readonly onUnauthorized?: () => Promise<string | null>

  constructor(options: {
    baseUrl?: string
    getAccessToken: () => string | null
    onUnauthorized?: () => Promise<string | null>
  }) {
    this.baseUrl = options.baseUrl ?? (import.meta.env.VITE_API_BASE_URL || '/api/v1')
    this.getAccessToken = options.getAccessToken
    this.onUnauthorized = options.onUnauthorized
  }

  isOnline(): boolean {
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
    return browserOnline && this.simulatedOnline
  }

  setSimulatedOnline(online: boolean): void {
    this.simulatedOnline = online
  }

  async push(payload: PushRequestPayload): Promise<PushResponse> {
    this.assertOnline()
    return this.request<PushResponse>('/sync/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async pull(workspaceId: string, clientId: string, sinceSequence: number): Promise<PullResponse> {
    this.assertOnline()
    const params = new URLSearchParams({
      workspaceId,
      clientId,
      sinceSequence: String(sinceSequence),
    })
    return this.request<PullResponse>(`/sync/pull?${params.toString()}`, {
      method: 'GET',
    })
  }

  async resolveConflict(
    conflictId: string,
    resolution: ConflictResolution,
    resolvedValue?: string
  ): Promise<ConflictRecord> {
    this.assertOnline()
    return this.request<ConflictRecord>(`/sync/conflicts/${conflictId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution, resolvedValue }),
    })
  }

  private assertOnline(): void {
    if (!this.isOnline()) {
      throw new OfflineTransportError()
    }
  }

  private async request<T>(path: string, init: RequestInit, retried = false): Promise<T> {
    const token = this.getAccessToken()
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    })

    if (res.status === 401 && !retried && this.onUnauthorized) {
      const nextToken = await this.onUnauthorized()
      if (nextToken) {
        return this.request<T>(path, init, true)
      }
    }

    if (!res.ok) {
      let msg = `HTTP ${res.status}`
      try {
        const body = await res.json()
        if (body?.message) msg = body.message
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(msg)
    }

    return res.json() as Promise<T>
  }
}

export type { PushRequestPayload as PushRequest }
