import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderKanban, Plus, UserPlus, Users } from 'lucide-react'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import type { WorkspaceRole } from '../../types/sync'

export function WorkspacesPage() {
  const { currentWorkspaceId, setCurrentWorkspaceId } = useAuthStore()
  const qc = useQueryClient()
  const [newName, setNewName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('EDITOR')
  const [error, setError] = useState<string | null>(null)

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: apiClient.listWorkspaces,
  })

  const { data: detail } = useQuery({
    queryKey: ['workspace-detail', currentWorkspaceId],
    queryFn: () => apiClient.getWorkspace(currentWorkspaceId!),
    enabled: Boolean(currentWorkspaceId),
  })

  const createMutation = useMutation({
    mutationFn: (name: string) => apiClient.createWorkspace(name),
    onSuccess: (ws) => {
      void qc.invalidateQueries({ queryKey: ['workspaces'] })
      setCurrentWorkspaceId(ws.id)
      setNewName('')
      setError(null)
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create workspace'),
  })

  const inviteMutation = useMutation({
    mutationFn: () => apiClient.addMember(currentWorkspaceId!, inviteEmail, inviteRole),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace-detail', currentWorkspaceId] })
      setInviteEmail('')
      setError(null)
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to add member'),
  })

  const handleCreate = (e: FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    createMutation.mutate(newName.trim())
  }

  const handleInvite = (e: FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim() || !currentWorkspaceId) return
    inviteMutation.mutate()
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Workspaces</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Manage isolated collaborative workspaces and role-based access control.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-medium flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-violet-400" />
            Your Workspaces
          </h2>

          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New workspace name..."
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Create
            </button>
          </form>

          <div className="divide-y divide-zinc-800/60">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                onClick={() => setCurrentWorkspaceId(ws.id)}
                className={`w-full py-2.5 px-3 text-left flex items-center justify-between rounded-md transition-colors ${
                  ws.id === currentWorkspaceId ? 'bg-zinc-800/70' : 'hover:bg-zinc-900/60'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-zinc-100">{ws.name}</p>
                  <p className="text-[11px] font-mono text-zinc-500">{ws.id}</p>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
                  {ws.currentUserRole}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-medium flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400" />
            Members {detail ? `— ${detail.name}` : ''}
          </h2>

          {detail?.currentUserRole === 'OWNER' && (
            <form onSubmit={handleInvite} className="flex flex-wrap gap-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="collaborator@syncforge.dev"
                className="flex-1 min-w-[160px] bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                className="bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="EDITOR">EDITOR</option>
                <option value="VIEWER">VIEWER</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          )}

          <div className="divide-y divide-zinc-800/60">
            {detail?.members.map((m) => (
              <div key={m.userId} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-200">{m.name}</p>
                  <p className="text-[11px] text-zinc-500">{m.email}</p>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
