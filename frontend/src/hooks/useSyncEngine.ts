import { useEffect, useState } from 'react'
import { mainDb } from '../database/syncDb'
import { refreshAccessToken } from '../services/apiClient'
import { subscribeWorkspaceEvents } from '../services/wsClient'
import { useAuthStore } from '../stores/authStore'
import { SyncEngine, type SyncEngineSnapshot } from '../sync-engine/SyncEngine'
import { HttpSyncTransport } from '../sync-engine/transport/httpTransport'

const transport = new HttpSyncTransport({
  getAccessToken: () => useAuthStore.getState().accessToken,
  onUnauthorized: refreshAccessToken,
})

export const mainSyncEngine = new SyncEngine(mainDb, transport, 'Primary Browser')

export function useSyncEngine(workspaceId: string | null) {
  const [snapshot, setSnapshot] = useState<SyncEngineSnapshot>(() => mainSyncEngine.getSnapshot())

  useEffect(() => {
    const unsub = mainSyncEngine.subscribe(setSnapshot)
    void mainSyncEngine.init(workspaceId ?? undefined)
    return unsub
  }, [workspaceId])

  useEffect(() => {
    const handleOnline = () => mainSyncEngine.setOnline(true, workspaceId ?? undefined)
    const handleOffline = () => mainSyncEngine.setOnline(false, workspaceId ?? undefined)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [workspaceId])

  useEffect(() => {
    if (!workspaceId) return
    void mainSyncEngine.syncNow(workspaceId)
    const unsubWs = subscribeWorkspaceEvents(
      workspaceId,
      () => {
        void mainSyncEngine.syncNow(workspaceId)
      },
      () => {
        if (mainSyncEngine.transport.isOnline()) {
          void mainSyncEngine.syncNow(workspaceId)
        }
      }
    )
    return unsubWs
  }, [workspaceId])

  return {
    engine: mainSyncEngine,
    snapshot,
  }
}
