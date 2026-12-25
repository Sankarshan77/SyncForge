import { useAuthStore } from '../stores/authStore'
import type {
  AuthResponse,
  ConflictRecord,
  ConflictStatus,
  DeviceRecord,
  OperationHistoryItem,
  ServerOperationStatus,
  SyncStatusResponse,
  UserProfile,
  Workspace,
  WorkspaceDetail,
  WorkspaceRole,
} from '../types/sync'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

export interface PagedResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  last: boolean
}

export async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken, setTokens, logout } = useAuthStore.getState()
  if (!refreshToken) return null
  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (!res.ok) {
      logout()
      return null
    }
    const data = (await res.json()) as AuthResponse
    setTokens(data.accessToken, data.refreshToken)
    return data.accessToken
  } catch {
    return null
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const { accessToken } = useAuthStore.getState()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers })

  if (res.status === 401 && !retried) {
    const next = await refreshAccessToken()
    if (next) {
      return apiFetch<T>(path, init, true)
    }
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body?.message) msg = body.message
    } catch {
      // ignore
    }
    throw new Error(msg)
  }

  if (res.status === 204) {
    return undefined as T
  }
  return res.json() as Promise<T>
}

export const apiClient = {
  // Auth
  register: (name: string, email: string, password: string) =>
    apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => apiFetch<UserProfile>('/auth/me'),

  // Workspaces
  listWorkspaces: () => apiFetch<Workspace[]>('/workspaces'),
  createWorkspace: (name: string) =>
    apiFetch<Workspace>('/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  getWorkspace: (id: string) => apiFetch<WorkspaceDetail>(`/workspaces/${id}`),
  addMember: (workspaceId: string, email: string, role: WorkspaceRole) =>
    apiFetch(`/workspaces/${workspaceId}/members`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),

  // Devices
  listDevices: () => apiFetch<DeviceRecord[]>('/devices'),
  registerDevice: (clientId: string, deviceName: string) =>
    apiFetch<DeviceRecord>('/devices/register', {
      method: 'POST',
      body: JSON.stringify({ clientId, deviceName }),
    }),
  deleteDevice: (deviceId: string) =>
    apiFetch<void>(`/devices/${deviceId}`, { method: 'DELETE' }),

  // Sync Status & History
  getSyncStatus: (workspaceId: string) =>
    apiFetch<SyncStatusResponse>(`/sync/status?workspaceId=${workspaceId}`),
  getSyncHistory: (
    workspaceId: string,
    page = 0,
    size = 20,
    status?: ServerOperationStatus
  ) => {
    const params = new URLSearchParams({
      workspaceId,
      page: String(page),
      size: String(size),
    })
    if (status) params.set('status', status)
    return apiFetch<PagedResponse<OperationHistoryItem>>(`/sync/history?${params.toString()}`)
  },
  listConflicts: (workspaceId: string, status?: ConflictStatus) => {
    const params = new URLSearchParams({ workspaceId })
    if (status) params.set('status', status)
    return apiFetch<ConflictRecord[]>(`/sync/conflicts?${params.toString()}`)
  },
}
