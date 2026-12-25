import { create } from 'zustand'
import type { AuthResponse, UserProfile } from '../types/sync'

interface AuthState {
  accessToken: string | null
  refreshToken: string | null
  user: UserProfile | null
  currentWorkspaceId: string | null
  setAuth: (res: AuthResponse) => void
  setTokens: (accessToken: string, refreshToken: string) => void
  setCurrentWorkspaceId: (id: string | null) => void
  logout: () => void
}

const STORAGE_KEY = 'syncforge_auth'

function loadInitial(): Pick<AuthState, 'accessToken' | 'refreshToken' | 'user' | 'currentWorkspaceId'> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { accessToken: null, refreshToken: null, user: null, currentWorkspaceId: null }
    const parsed = JSON.parse(raw)
    return {
      accessToken: parsed.accessToken ?? null,
      refreshToken: parsed.refreshToken ?? null,
      user: parsed.user ?? null,
      currentWorkspaceId: parsed.currentWorkspaceId ?? null,
    }
  } catch {
    return { accessToken: null, refreshToken: null, user: null, currentWorkspaceId: null }
  }
}

function persist(state: Pick<AuthState, 'accessToken' | 'refreshToken' | 'user' | 'currentWorkspaceId'>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage errors
  }
}

const initial = loadInitial()

export const useAuthStore = create<AuthState>((set, get) => ({
  ...initial,
  setAuth: (res) => {
    const next = {
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
      user: res.user,
      currentWorkspaceId: get().currentWorkspaceId,
    }
    persist(next)
    set(next)
  },
  setTokens: (accessToken, refreshToken) => {
    const s = get()
    const next = {
      accessToken,
      refreshToken,
      user: s.user,
      currentWorkspaceId: s.currentWorkspaceId,
    }
    persist(next)
    set({ accessToken, refreshToken })
  },
  setCurrentWorkspaceId: (id) => {
    const s = get()
    const next = {
      accessToken: s.accessToken,
      refreshToken: s.refreshToken,
      user: s.user,
      currentWorkspaceId: id,
    }
    persist(next)
    set({ currentWorkspaceId: id })
  },
  logout: () => {
    localStorage.removeItem(STORAGE_KEY)
    set({ accessToken: null, refreshToken: null, user: null, currentWorkspaceId: null })
  },
}))
