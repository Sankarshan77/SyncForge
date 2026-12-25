import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Trash2, Wifi } from 'lucide-react'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'

export function DevicesPage() {
  const { currentWorkspaceId } = useAuthStore()
  const { snapshot } = useSyncEngine(currentWorkspaceId)
  const qc = useQueryClient()

  const { data: devices = [], isLoading } = useQuery({
    queryKey: ['devices'],
    queryFn: apiClient.listDevices,
  })

  const deleteMutation = useMutation({
    mutationFn: apiClient.deleteDevice,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['devices'] }),
  })

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Registered Devices</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Each browser installation maintains a persistent client UUID and independent sync cursor.
          </p>
        </div>
        {isLoading && <span className="text-xs text-zinc-500 font-mono">Loading...</span>}
      </div>

      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden">
        {devices.length === 0 ? (
          <div className="p-10 text-center text-xs text-zinc-500">
            No devices registered yet. Trigger a sync to register this browser client.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/60">
            {devices.map((d) => {
              const isCurrent = d.clientId === snapshot.clientId
              return (
                <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-blue-400">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-zinc-100">{d.deviceName}</span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 flex items-center gap-1">
                            <Wifi className="w-2.5 h-2.5" /> This Device
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-zinc-500 truncate">
                        clientId: {d.clientId}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-xs text-zinc-300 font-mono">
                        {new Date(d.lastSeenAt).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-zinc-500">Last active</p>
                    </div>
                    <button
                      onClick={() => deleteMutation.mutate(d.id)}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-zinc-900"
                      title="Remove device"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
