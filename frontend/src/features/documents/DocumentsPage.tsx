import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  FileText,
  Plus,
  Trash2,
  WifiOff,
  Clock,
} from 'lucide-react'
import { mainDb } from '../../database/syncDb'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'

export function DocumentsPage() {
  const { currentWorkspaceId } = useAuthStore()
  const { engine, snapshot } = useSyncEngine(currentWorkspaceId)
  const { searchQuery } = useOutletContext<{ searchQuery: string }>()

  const docs = useLiveQuery(
    async () => {
      if (!currentWorkspaceId) return []
      return engine.store.listDocuments(currentWorkspaceId)
    },
    [currentWorkspaceId],
    []
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [content, setContent] = useState('')
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)

  const filteredDocs = docs.filter((d) =>
    searchQuery
      ? d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.description.toLowerCase().includes(searchQuery.toLowerCase())
      : true
  )

  const selectedDoc = docs.find((d) => d.id === selectedId) ?? filteredDocs[0] ?? null

  useEffect(() => {
    if (selectedDoc) {
      setSelectedId(selectedDoc.id)
      setTitle(selectedDoc.title)
      setDescription(selectedDoc.description)
      setContent(selectedDoc.content)
    }
  }, [selectedDoc?.id, selectedDoc?.currentRevision, selectedDoc?.updatedAt])

  if (!currentWorkspaceId) {
    return (
      <div className="p-8 text-center border border-dashed border-zinc-800 rounded-xl text-sm text-zinc-400">
        Select a workspace first.
      </div>
    )
  }

  const handleCreate = async () => {
    const doc = await engine.createDocument(
      currentWorkspaceId,
      `Untitled Document ${docs.length + 1}`,
      'Offline-first collaborative note',
      'Start writing here. Changes persist immediately to IndexedDB.'
    )
    setSelectedId(doc.id)
  }

  const handleSaveField = async (changes: { title?: string; description?: string; content?: string }) => {
    if (!selectedDoc) return
    await engine.updateDocument(currentWorkspaceId, selectedDoc.id, changes, true)
    setLastSavedAt(new Date().toLocaleTimeString())
  }

  const handleDelete = async (docId: string) => {
    await engine.deleteDocument(currentWorkspaceId, docId, true)
    if (selectedId === docId) setSelectedId(null)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-7xl mx-auto h-[calc(100vh-8.5rem)]">
      {/* Document List */}
      <div className="lg:col-span-4 bg-[#111114] border border-zinc-800/80 rounded-xl flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-zinc-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Documents</h2>
            <p className="text-[11px] text-zinc-500">Backed by IndexedDB ({mainDb.name})</p>
          </div>
          <button
            onClick={handleCreate}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/50">
          {filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No documents yet. Click &ldquo;New&rdquo; to create one — works even offline.
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => setSelectedId(doc.id)}
                className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                  selectedDoc?.id === doc.id
                    ? 'bg-zinc-800/70 border-l-2 border-l-violet-500'
                    : 'hover:bg-zinc-900/60'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <p className="text-sm font-medium text-zinc-100 truncate">{doc.title || 'Untitled'}</p>
                  </div>
                  <p className="text-xs text-zinc-500 truncate">{doc.description || 'No description'}</p>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
                    <span>rev {doc.currentRevision}</span>
                    {doc.dirty && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300">
                        unsynced
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    void handleDelete(doc.id)
                  }}
                  className="p-1 text-zinc-500 hover:text-rose-400 rounded"
                  title="Delete document"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="lg:col-span-8 bg-[#111114] border border-zinc-800/80 rounded-xl flex flex-col overflow-hidden">
        {!selectedDoc ? (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-sm p-8">
            <FileText className="w-8 h-8 mb-2 opacity-40" />
            Select a document or create a new one to edit locally.
          </div>
        ) : (
          <>
            <div className="px-5 py-3 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-900/30">
              <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
                <span>ID: {selectedDoc.id.slice(0, 8)}</span>
                <span>Rev: {selectedDoc.currentRevision}</span>
                {selectedDoc.dirty ? (
                  <span className="flex items-center gap-1 text-amber-300">
                    <Clock className="w-3 h-3" /> Pending sync
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Check className="w-3 h-3" /> Synced
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                {!snapshot.online && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                    <WifiOff className="w-3 h-3" /> Offline — saved locally
                  </span>
                )}
                {lastSavedAt && (
                  <span className="text-[11px] text-zinc-500 font-mono">Saved {lastSavedAt}</span>
                )}
              </div>
            </div>

            <div className="flex-1 p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
                  Title (field rev {selectedDoc.fieldRevisions?.title ?? selectedDoc.currentRevision})
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => void handleSaveField({ title })}
                  className="w-full bg-zinc-900/70 border border-zinc-800 rounded-lg px-3.5 py-2 text-base font-medium text-zinc-100 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
                  Description (field rev {selectedDoc.fieldRevisions?.description ?? selectedDoc.currentRevision})
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => void handleSaveField({ description })}
                  className="w-full bg-zinc-900/70 border border-zinc-800 rounded-lg px-3.5 py-2 text-sm text-zinc-200 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="flex-1 flex flex-col">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
                  Content (field rev {selectedDoc.fieldRevisions?.content ?? selectedDoc.currentRevision})
                </label>
                <textarea
                  rows={10}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onBlur={() => void handleSaveField({ content })}
                  className="w-full bg-zinc-900/70 border border-zinc-800 rounded-lg p-3.5 text-sm text-zinc-200 font-mono leading-relaxed focus:outline-none focus:border-violet-500 resize-y"
                />
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => void handleSaveField({ title, description, content })}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white transition-colors"
                >
                  Save Local Changes
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
