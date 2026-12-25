export const MAX_SYNC_RETRIES = 5

export function computeBackoffMs(retryCount: number, baseMs = 500, maxMs = 15_000): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, retryCount))
  const jitter = Math.floor(Math.random() * 250)
  return exp + jitter
}

export function isRetryableError(err: unknown): boolean {
  if (!(err instanceof Error)) return true
  const msg = err.message.toLowerCase()
  if (msg.includes('forbidden') || msg.includes('unauthorized') || msg.includes('validation')) {
    return false
  }
  return true
}
