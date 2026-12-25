import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  GitMerge,
  Layers,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'

export function DashboardPage() {
  const { currentWorkspaceId } = useAuthStore()
  const { snapshot } = useSyncEngine(currentWorkspaceId)

  const { data: status, isLoading } = useQuery({
    queryKey: ['sync-status', currentWorkspaceId],
    queryFn: () => apiClient.getSyncStatus(currentWorkspaceId!),
    enabled: Boolean(currentWorkspaceId) && snapshot.online,
    refetchInterval: 8_000,
  })

  if (!currentWorkspaceId) {
    return (
      <div className="p-8 text-center border border-dashed border-zinc-800 rounded-xl text-sm text-zinc-400">
        Select or create a workspace to view synchronization telemetry.
      </div>
    )
  }

  const totalOps = status?.totalOperations ?? 0
  const successOps = (status?.acceptedOperations ?? 0) + (status?.mergedOperations ?? 0)
  const successRate = totalOps > 0 ? Math.round((successOps / totalOps) * 100) : 100

  const chartData = [
    { name: 'Accepted', count: status?.acceptedOperations ?? 0, color: '#10b981' },
    { name: 'Merged', count: status?.mergedOperations ?? 0, color: '#3b82f6' },
    { name: 'Conflict', count: status?.conflictOperations ?? 0, color: '#f59e0b' },
    { name: 'Rejected', count: status?.rejectedOperations ?? 0, color: '#f43f5e' },
  ]

  const kpis = [
    {
      label: 'Total Documents',
      value: status?.totalDocuments ?? 0,
      icon: FileText,
      sub: `Server seq #${status?.currentServerSequence ?? snapshot.lastServerSequence}`,
    },
    {
      label: 'Connected Devices',
      value: status?.connectedDevices ?? 0,
      icon: Cpu,
      sub: 'Registered client IDs',
    },
    {
      label: 'Pending Local Ops',
      value: snapshot.pendingCount,
      icon: Layers,
      sub: snapshot.online ? 'Ready to push' : 'Queued offline',
    },
    {
      label: 'Open Conflicts',
      value: status?.openConflicts ?? snapshot.openConflictCount,
      icon: AlertTriangle,
      sub: (status?.openConflicts ?? 0) > 0 ? 'Requires resolution' : 'All converged',
    },
    {
      label: 'Sync Success Rate',
      value: `${successRate}%`,
      icon: CheckCircle2,
      sub: `${totalOps} total operations`,
    },
    {
      label: 'Last Sync',
      value: status?.lastSyncAt ? new Date(status.lastSyncAt).toLocaleTimeString() : 'Never',
      icon: Clock,
      sub: snapshot.online ? 'Transport active' : 'Offline mode',
    },
  ]

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Synchronization Overview</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Live telemetry from PostgreSQL operations journal and local IndexedDB queue.
          </p>
        </div>
        {isLoading && <span className="text-xs text-zinc-500 font-mono">Refreshing...</span>}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <div
              key={kpi.label}
              className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4 flex items-start justify-between"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium text-zinc-400">{kpi.label}</p>
                <p className="text-2xl font-semibold tracking-tight font-mono text-zinc-100">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-zinc-500">{kpi.sub}</p>
              </div>
              <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-violet-400">
                <Icon className="w-4 h-4" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Charts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 bg-[#111114] border border-zinc-800/80 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-200 flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-blue-400" />
              Operation Outcomes
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">All-time</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-3 bg-[#111114] border border-zinc-800/80 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-medium text-zinc-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-violet-400" />
            Recent Server Operations
          </h2>

          {(!status?.recentActivity || status.recentActivity.length === 0) ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              No synchronized operations recorded yet. Create or edit a document to begin.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/60 max-h-56 overflow-y-auto">
              {status.recentActivity.map((op) => (
                <div key={op.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
                      #{op.serverSequence ?? '-'}
                    </span>
                    <span className="font-medium text-zinc-200">{op.operationType}</span>
                    <span className="font-mono text-zinc-500 truncate">
                      doc:{op.entityId.slice(0, 8)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                    <span className="text-[11px] text-zinc-500 font-mono">
                      {new Date(op.processedAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
