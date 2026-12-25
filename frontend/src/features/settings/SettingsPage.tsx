import { useState } from 'react'
import { Database, RefreshCw, ShieldCheck } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'

export function SettingsPage() {
  const { currentWorkspaceId, user } = useAuthStore()
  const { engine, snapshot } = useSyncEngine(currentWorkspaceId)
  const [message, setMessage] = useState<string | null>(null)

  const handleRecover = async () => {
    const count = await engine.journal.recoverInterrupted()
    setMessage(`Recovered ${count} interrupted operation(s).`)
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Client &amp; Engine Settings</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Inspect local IndexedDB identity, cursor state, and recovery controls.
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {message}
        </div>
      )}

      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-medium flex items-center gap-2">
          <Database className="w-4 h-4 text-violet-400" />
          Local Client Identity (IndexedDB)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
            <p className="text-zinc-500 mb-1">Client UUID</p>
            <p className="font-mono text-zinc-200 break-all">{snapshot.clientId || 'Initializing...'}</p>
          </div>
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
            <p className="text-zinc-500 mb-1">Device Name</p>
            <p className="font-mono text-zinc-200">{snapshot.deviceName}</p>
          </div>
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
            <p className="text-zinc-500 mb-1">Workspace Cursor</p>
            <p className="font-mono text-zinc-200">seq #{snapshot.lastServerSequence}</p>
          </div>
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
            <p className="text-zinc-500 mb-1">Authenticated User</p>
            <p className="font-mono text-zinc-200">{user?.email}</p>
          </div>
        </div>
      </div>

      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-medium flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-400" />
            Journal Recovery
          </h2>
          <p className="text-xs text-zinc-400">
            Re-queue any operations left in SYNCING state after an unexpected crash or reload.
          </p>
        </div>
        <button
          onClick={() => void handleRecover()}
          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Recover
        </button>
      </div>
    </div>
  )
}
