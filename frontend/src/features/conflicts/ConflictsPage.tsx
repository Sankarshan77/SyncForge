import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, GitCompare } from 'lucide-react'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'
import type { ConflictRecord, ConflictResolution } from '../../types/sync'

export function ConflictsPage() {
  const { currentWorkspaceId } = useAuthStore()
  const { engine } = useSyncEngine(currentWorkspaceId)
  const qc = useQueryClient()

  const [filter, setFilter] = useState<'OPEN' | 'RESOLVED'>('OPEN')
  const [manualValues, setManualValues] = useState<Record<string, string>>({})
  const [resolvingId, setResolvingId] = useState<string | null>(null)

  const { data: conflicts = [], isLoading } = useQuery({
    queryKey: ['conflicts', currentWorkspaceId, filter],
    queryFn: () => apiClient.listConflicts(currentWorkspaceId!, filter),
    enabled: Boolean(currentWorkspaceId),
    refetchInterval: 6_000,
  })

  const handleResolve = async (c: ConflictRecord, resolution: ConflictResolution) => {
    if (!currentWorkspaceId) return
    setResolvingId(c.id)
    try {
      const manualVal = manualValues[c.id] ?? `${c.serverValue ?? ''}\n${c.localValue ?? ''}`
      await engine.resolveConflict(
        currentWorkspaceId,
        c.id,
        resolution,
        resolution === 'MANUAL_MERGE' ? manualVal : undefined
      )
      await qc.invalidateQueries({ queryKey: ['conflicts', currentWorkspaceId] })
      await qc.invalidateQueries({ queryKey: ['sync-status', currentWorkspaceId] })
    } finally {
      setResolvingId(null)
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Conflict Resolution</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Concurrent edits to the same field are never silently overwritten. Inspect and resolve explicitly.
          </p>
        </div>

        <div className="flex gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
          {(['OPEN', 'RESOLVED'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                filter === tab ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-zinc-500 font-mono">Loading conflicts...</div>
      ) : conflicts.length === 0 ? (
        <div className="p-12 text-center bg-[#111114] border border-zinc-800/80 rounded-xl space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
          <p className="text-sm font-medium text-zinc-200">
            No {filter.toLowerCase()} conflicts
          </p>
          <p className="text-xs text-zinc-500">
            All document fields in this workspace are currently consistent.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {conflicts.map((c) => {
            const draftMerge =
              manualValues[c.id] ?? `${c.serverValue ?? ''}\n${c.localValue ?? ''}`
            return (
              <div
                key={c.id}
                className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/60 pb-3">
                  <div className="flex items-center gap-2.5">
                    {c.status === 'OPEN' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    <span className="text-sm font-semibold text-zinc-100">{c.documentTitle}</span>
                    <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 font-mono text-[11px]">
                      field: {c.fieldName}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500">
                    baseRev {c.baseRevision} vs serverRev {c.serverRevision}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-lg bg-zinc-900/80 border border-blue-500/20 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-blue-300">
                      <span>INCOMING (LOCAL)</span>
                      <span>op:{c.localOperationId.slice(0, 8)}</span>
                    </div>
                    <pre className="text-xs text-zinc-200 whitespace-pre-wrap font-mono">
                      {c.localValue ?? '(empty)'}
                    </pre>
                  </div>

                  <div className="p-3.5 rounded-lg bg-zinc-900/80 border border-violet-500/20 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-violet-300">
                      <span>CURRENT (SERVER)</span>
                      <span>op:{c.serverOperationId ? c.serverOperationId.slice(0, 8) : '-'}</span>
                    </div>
                    <pre className="text-xs text-zinc-200 whitespace-pre-wrap font-mono">
                      {c.serverValue ?? '(empty)'}
                    </pre>
                  </div>
                </div>

                {c.status === 'OPEN' ? (
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5 mb-1">
                        <GitCompare className="w-3.5 h-3.5" /> Manual Merge Value
                      </label>
                      <textarea
                        rows={3}
                        value={draftMerge}
                        onChange={(e) =>
                          setManualValues((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 justify-end">
                      <button
                        disabled={resolvingId === c.id}
                        onClick={() => void handleResolve(c, 'KEEP_LOCAL')}
                        className="px-3 py-1.5 rounded-md bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-xs font-medium text-blue-200"
                      >
                        Keep Local
                      </button>
                      <button
                        disabled={resolvingId === c.id}
                        onClick={() => void handleResolve(c, 'KEEP_SERVER')}
                        className="px-3 py-1.5 rounded-md bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-xs font-medium text-violet-200"
                      >
                        Keep Server
                      </button>
                      <button
                        disabled={resolvingId === c.id}
                        onClick={() => void handleResolve(c, 'MANUAL_MERGE')}
                        className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white"
                      >
                        Apply Manual Merge
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-xs">
                    <span className="font-mono text-emerald-300">
                      Resolved via {c.resolution}
                    </span>{' '}
                    <span className="text-zinc-400">
                      at {c.resolvedAt ? new Date(c.resolvedAt).toLocaleString() : ''}
                    </span>
                    <pre className="mt-1.5 font-mono text-zinc-200 whitespace-pre-wrap">
                      {c.resolvedValue}
                    </pre>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
