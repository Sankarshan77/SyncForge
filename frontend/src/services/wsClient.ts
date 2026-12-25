/**
 * Lightweight STOMP-over-WebSocket client for real-time workspace sync notifications.
 * Falls back gracefully to periodic pull polling if WebSocket connectivity fails.
 */
export interface WsSyncEvent {
  type: string
  workspaceId: string
  entityId: string | null
  serverSequence: number
  timestamp: string
}

export function subscribeWorkspaceEvents(
  workspaceId: string,
  onEvent: (event: WsSyncEvent) => void,
  onFallbackPoll: () => void
): () => void {
  let ws: WebSocket | null = null
  let closed = false
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null

  const wsBase = import.meta.env.VITE_WS_URL
  const wsUrl = wsBase
    ? wsBase.replace(/^http/, 'ws')
    : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`

  const startPollingFallback = () => {
    if (pollTimer || closed) return
    pollTimer = setInterval(onFallbackPoll, 10_000)
  }

  const stopPollingFallback = () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  const connect = () => {
    if (closed) return
    try {
      ws = new WebSocket(wsUrl)
      ws.onopen = () => {
        stopPollingFallback()
        ws?.send('CONNECT\naccept-version:1.2\nhost:localhost\n\n\0')
      }
      ws.onmessage = (msg) => {
        const data = String(msg.data)
        if (data.startsWith('CONNECTED')) {
          ws?.send(`SUBSCRIBE\nid:sub-${workspaceId}\ndestination:/topic/workspaces/${workspaceId}\n\n\0`)
        } else if (data.startsWith('MESSAGE')) {
          const bodyIdx = data.indexOf('\n\n')
          if (bodyIdx !== -1) {
            const rawJson = data.slice(bodyIdx + 2).replace(/\0+$/, '').trim()
            try {
              const parsed = JSON.parse(rawJson) as WsSyncEvent
              onEvent(parsed)
            } catch {
              // ignore malformed frame
            }
          }
        }
      }
      ws.onerror = () => {
        startPollingFallback()
      }
      ws.onclose = () => {
        startPollingFallback()
        if (!closed) {
          reconnectTimer = setTimeout(connect, 5_000)
        }
      }
    } catch {
      startPollingFallback()
    }
  }

  connect()

  return () => {
    closed = true
    stopPollingFallback()
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close()
    }
  }
}
