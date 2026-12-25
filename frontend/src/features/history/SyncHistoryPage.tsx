import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, History } from 'lucide-react'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import type { ServerOperationStatus } from '../../types/sync'

export function SyncHistoryPage() {
  const { currentWorkspaceId } = useAuthStore()
  const [page, setPage] = useState(0)
  const [statusFilter, setStatusFilter] = useState<ServerOperationStatus | ''>('')

  const { data, isLoading } = useQuery({
    queryKey: ['sync-history', currentWorkspaceId, page, statusFilter],
    queryFn: () =>
      apiClient.getSyncHistory(
        currentWorkspaceId!,
        page,
        15,
        statusFilter || undefined
      ),
    enabled: Boolean(currentWorkspaceId),
  })

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <History className="w-5 h-5 text-violet-400" />
            Synchronization History
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Immutable server-sequenced log of all pushed operations.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ServerOperationStatus | '')
            setPage(0)
          }}
          className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200"
        >
          <option value="">All Statuses</option>
          <option value="ACCEPTED">ACCEPTED</option>
          <option value="MERGED">MERGED</option>
          <option value="CONFLICT">CONFLICT</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800/80 text-[11px] font-mono uppercase text-zinc-500 bg-zinc-900/40">
            <tr>
              <th className="py-3 px-4">Seq</th>
              <th className="py-3 px-4">Operation ID</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Document</th>
              <th className="py-3 px-4">Base Rev</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Processed At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500 font-mono">
                  Loading history...
                </td>
              </tr>
            ) : !data || data.content.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  No operations recorded yet.
                </td>
              </tr>
            ) : (
              data.content.map((op) => (
                <tr key={op.id} className="hover:bg-zinc-900/40">
                  <td className="py-2.5 px-4 font-mono text-zinc-300">
                    #{op.serverSequence ?? '-'}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-zinc-400">
                    {op.operationId.slice(0, 12)}...
                  </td>
                  <td className="py-2.5 px-4 font-medium text-zinc-200">{op.operationType}</td>
                  <td className="py-2.5 px-4 font-mono text-zinc-400">
                    {op.entityId.slice(0, 8)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-zinc-400">{op.baseRevision}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                        op.status === 'ACCEPTED'
                          ? 'bg-emerald-500/10 text-emerald-300'
                          : op.status === 'MERGED'
                            ? 'bg-blue-500/10 text-blue-300'
                            : op.status === 'CONFLICT'
                              ? 'bg-amber-500/10 text-amber-300'
                              : 'bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {op.status}
                    </span>
                    {op.errorMessage && (
                      <span className="ml-2 text-rose-400">{op.errorMessage}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-zinc-500">
                    {new Date(op.processedAt).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>
            Page {data.page + 1} of {data.totalPages} ({data.totalElements} operations)
          </span>
          <div className="flex gap-2">
            <button
              disabled={data.page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-md border border-zinc-800 disabled:opacity-40 hover:bg-zinc-900"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={data.last}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-md border border-zinc-800 disabled:opacity-40 hover:bg-zinc-900"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
