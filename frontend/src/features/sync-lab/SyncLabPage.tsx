import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Play,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { SyncForgeDatabase } from '../../database/syncDb'
import { refreshAccessToken } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import { SyncEngine, type SyncEngineSnapshot } from '../../sync-engine/SyncEngine'
import { HttpSyncTransport } from '../../sync-engine/transport/httpTransport'
import type { ConflictRecord, ConflictResolution, LocalDocument } from '../../types/sync'

const labDbA = new SyncForgeDatabase('syncforge_lab_a')
const labDbB = new SyncForgeDatabase('syncforge_lab_b')

export function SyncLabPage() {
  const { currentWorkspaceId } = useAuthStore()

  const { engineA, engineB } = useMemo(() => {
    const getToken = () => useAuthStore.getState().accessToken
    const tA = new HttpSyncTransport({ getAccessToken: getToken, onUnauthorized: refreshAccessToken })
    const tB = new HttpSyncTransport({ getAccessToken: getToken, onUnauthorized: refreshAccessToken })
    return {
      engineA: new SyncEngine(labDbA, tA, 'Lab Simulator A'),
      engineB: new SyncEngine(labDbB, tB, 'Lab Simulator B'),
    }
  }, [])

  const [snapA, setSnapA] = useState<SyncEngineSnapshot>(() => engineA.getSnapshot())
  const [snapB, setSnapB] = useState<SyncEngineSnapshot>(() => engineB.getSnapshot())
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [scenarioStatus, setScenarioStatus] = useState<string | null>(null)
  const [runningScenario, setRunningScenario] = useState(false)

  useEffect(() => {
    const uA = engineA.subscribe(setSnapA)
    const uB = engineB.subscribe(setSnapB)
    void engineA.init(currentWorkspaceId ?? undefined)
    void engineB.init(currentWorkspaceId ?? undefined)
    return () => {
      uA()
      uB()
    }
  }, [engineA, engineB, currentWorkspaceId])

  const docsA = useLiveQuery(
    async () => (currentWorkspaceId ? engineA.store.listDocuments(currentWorkspaceId) : []),
    [currentWorkspaceId],
    []
  )
  const docsB = useLiveQuery(
    async () => (currentWorkspaceId ? engineB.store.listDocuments(currentWorkspaceId) : []),
    [currentWorkspaceId],
    []
  )
  const conflicts = useLiveQuery(
    async () =>
      currentWorkspaceId
        ? labDbA.conflicts
            .where('workspaceId')
            .equals(currentWorkspaceId)
            .filter((c) => c.status === 'OPEN')
            .toArray()
        : [],
    [currentWorkspaceId],
    []
  )

  const activeDocA = docsA.find((d) => d.id === selectedDocId) ?? docsA[0] ?? null
  const activeDocB = docsB.find((d) => d.id === (activeDocA?.id ?? selectedDocId)) ?? docsB[0] ?? null

  if (!currentWorkspaceId) {
    return (
      <div className="p-8 text-center border border-dashed border-zinc-800 rounded-xl text-sm text-zinc-400">
        Select or create a workspace to launch the Multi-Device Sync Laboratory.
      </div>
    )
  }

  const resetDemo = async (): Promise<LocalDocument> => {
    engineA.setOnline(true)
    engineB.setOnline(true)
    await Promise.all([
      labDbA.documents.clear(),
      labDbA.operations.clear(),
      labDbA.syncCursors.clear(),
      labDbA.conflicts.clear(),
      labDbB.documents.clear(),
      labDbB.operations.clear(),
      labDbB.syncCursors.clear(),
      labDbB.conflicts.clear(),
    ])
    const doc = await engineA.createDocument(
      currentWorkspaceId,
      'Project Alpha',
      'Initial baseline description',
      'Shared collaborative content v1.',
      false
    )
    await engineA.syncNow(currentWorkspaceId)
    await engineB.syncNow(currentWorkspaceId)
    setSelectedDocId(doc.id)
    setScenarioStatus('Baseline document created and synchronized across Client A and Client B.')
    return doc
  }

  const runScenario = async (name: string, fn: () => Promise<void>) => {
    setRunningScenario(true)
    setScenarioStatus(`Running: ${name}...`)
    try {
      await fn()
    } catch (err) {
      setScenarioStatus(`Scenario error: ${err instanceof Error ? err.message : 'Unknown'}`)
    } finally {
      setRunningScenario(false)
    }
  }

  const scenarios = [
    {
      id: 'non-conflicting',
      label: '1. Non-Conflicting Merge',
      run: () =>
        runScenario('Non-Conflicting Concurrent Edits', async () => {
          const doc = await resetDemo()
          engineA.setOnline(false, currentWorkspaceId)
          engineB.setOnline(false, currentWorkspaceId)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { title: 'Project Alpha (Renamed by A)' }, false)
          await engineB.updateDocument(currentWorkspaceId, doc.id, { description: 'Updated description from B' }, false)
          engineA.setOnline(true)
          engineB.setOnline(true)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          await engineA.syncNow(currentWorkspaceId)
          setScenarioStatus('Merged automatically! Both Title (A) and Description (B) converged.')
        }),
    },
    {
      id: 'conflict',
      label: '2. Same-Field Conflict',
      run: () =>
        runScenario('Same-Field Conflict Detection', async () => {
          const doc = await resetDemo()
          engineA.setOnline(false, currentWorkspaceId)
          engineB.setOnline(false, currentWorkspaceId)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { title: 'Alpha — Client A Edit' }, false)
          await engineB.updateDocument(currentWorkspaceId, doc.id, { title: 'Alpha — Client B Edit' }, false)
          engineA.setOnline(true)
          engineB.setOnline(true)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          await engineA.syncNow(currentWorkspaceId)
          setScenarioStatus('Conflict detected on "title"! Resolve it below to converge both clients.')
        }),
    },
    {
      id: 'duplicate',
      label: '3. Duplicate Operation Delivery',
      run: () =>
        runScenario('Duplicate Operation Idempotency', async () => {
          const doc = await resetDemo()
          const opId = crypto.randomUUID()
          const payload = {
            clientId: snapA.clientId,
            workspaceId: currentWorkspaceId,
            deviceName: snapA.deviceName,
            operations: [
              {
                operationId: opId,
                entityId: doc.id,
                operationType: 'UPDATE' as const,
                baseRevision: 1,
                modifiedFields: { content: 'Idempotent update payload' },
                createdAt: new Date().toISOString(),
              },
            ],
          }
          const first = await engineA.transport.push(payload)
          const second = await engineA.transport.push(payload)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          setScenarioStatus(
            `Push #1 duplicate=${first.acks[0].duplicate}, Push #2 duplicate=${second.acks[0].duplicate} (same seq #${second.acks[0].serverSequence}).`
          )
        }),
    },
    {
      id: 'interrupted',
      label: '4. Network Drop & Retry',
      run: () =>
        runScenario('Network Interruption & Safe Retry', async () => {
          const doc = await resetDemo()
          engineA.setOnline(false, currentWorkspaceId)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { content: 'Edited before drop' }, false)
          await engineA.syncNow(currentWorkspaceId)
          engineA.setOnline(true)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          setScenarioStatus('Pending op survived offline sync attempt and converged on reconnect.')
        }),
    },
    {
      id: 'refresh-recovery',
      label: '5. Crash / Refresh Recovery',
      run: () =>
        runScenario('Crash Recovery of SYNCING Ops', async () => {
          const doc = await resetDemo()
          engineA.setOnline(false, currentWorkspaceId)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { description: 'In-flight before crash' }, false)
          const pending = await engineA.journal.getPending(currentWorkspaceId)
          await engineA.journal.markSyncing(pending.map((p) => p.operationId))
          // Re-init simulates browser reload
          await engineA.init(currentWorkspaceId)
          engineA.setOnline(true)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          setScenarioStatus('Interrupted SYNCING op recovered to PENDING on init and synced.')
        }),
    },
    {
      id: 'sequential',
      label: '6. Multi-Update Batch',
      run: () =>
        runScenario('Sequential Offline Batch', async () => {
          const doc = await resetDemo()
          engineA.setOnline(false, currentWorkspaceId)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { title: 'Step 1 Title' }, false)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { description: 'Step 2 Desc' }, false)
          await engineA.updateDocument(currentWorkspaceId, doc.id, { content: 'Step 3 Content' }, false)
          engineA.setOnline(true)
          await engineA.syncNow(currentWorkspaceId)
          await engineB.syncNow(currentWorkspaceId)
          setScenarioStatus('3 sequential offline operations pushed and applied in order.')
        }),
    },
  ]

  const resolveConflict = async (c: ConflictRecord, resolution: ConflictResolution) => {
    const val = resolution === 'MANUAL_MERGE' ? `${c.serverValue} + ${c.localValue}` : undefined
    await engineA.resolveConflict(currentWorkspaceId, c.id, resolution, val)
    await engineB.syncNow(currentWorkspaceId)
    setScenarioStatus(`Conflict resolved (${resolution}); Client A and Client B converged.`)
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-violet-400" />
            Multi-Device Sync Laboratory
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Two independent IndexedDB databases, client UUIDs, cursors, and transports running against the real backend.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={runningScenario}
            onClick={() => void resetDemo()}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Demo
          </button>
          <button
            disabled={runningScenario}
            onClick={() => {
              void engineA.syncNow(currentWorkspaceId)
              void engineB.syncNow(currentWorkspaceId)
            }}
            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync Both
          </button>
        </div>
      </div>

      {/* Scenario Bar */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {scenarios.map((s) => (
            <button
              key={s.id}
              disabled={runningScenario}
              onClick={() => void s.run()}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3 h-3 text-violet-400" />
              {s.label}
            </button>
          ))}
        </div>
        {scenarioStatus && (
          <div className="px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200 font-mono">
            {scenarioStatus}
          </div>
        )}
      </div>

      {/* Inline Conflict Banner */}
      {conflicts.length > 0 && (
        <div className="bg-amber-500/5 border border-amber-500/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            {conflicts.length} Open Conflict(s) Detected
          </div>
          {conflicts.map((c) => (
            <div key={c.id} className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <p className="font-mono text-zinc-300">
                  field: <span className="text-violet-300">{c.fieldName}</span> (baseRev {c.baseRevision} vs serverRev {c.serverRevision})
                </p>
                <p className="text-zinc-400 font-mono">
                  Server: &ldquo;{c.serverValue}&rdquo; | Local: &ldquo;{c.localValue}&rdquo;
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void resolveConflict(c, 'KEEP_LOCAL')}
                  className="px-2.5 py-1 rounded bg-blue-600/20 border border-blue-500/30 text-blue-200"
                >
                  Keep Local
                </button>
                <button
                  onClick={() => void resolveConflict(c, 'KEEP_SERVER')}
                  className="px-2.5 py-1 rounded bg-violet-600/20 border border-violet-500/30 text-violet-200"
                >
                  Keep Server
                </button>
                <button
                  onClick={() => void resolveConflict(c, 'MANUAL_MERGE')}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                >
                  Merge Both
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Side-by-Side Simulators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SimulatorPane
          label="Client A"
          accent="blue"
          dbName="syncforge_lab_a"
          engine={engineA}
          snap={snapA}
          doc={activeDocA}
          workspaceId={currentWorkspaceId}
        />
        <SimulatorPane
          label="Client B"
          accent="violet"
          dbName="syncforge_lab_b"
          engine={engineB}
          snap={snapB}
          doc={activeDocB}
          workspaceId={currentWorkspaceId}
        />
      </div>
    </div>
  )
}

function SimulatorPane(props: {
  label: string
  accent: 'blue' | 'violet'
  dbName: string
  engine: SyncEngine
  snap: SyncEngineSnapshot
  doc: LocalDocument | null
  workspaceId: string
}) {
  const { label, accent, dbName, engine, snap, doc, workspaceId } = props
  const [title, setTitle] = useState(doc?.title ?? '')
  const [description, setDescription] = useState(doc?.description ?? '')
  const [content, setContent] = useState(doc?.content ?? '')

  useEffect(() => {
    setTitle(doc?.title ?? '')
    setDescription(doc?.description ?? '')
    setContent(doc?.content ?? '')
  }, [doc?.id, doc?.title, doc?.description, doc?.content, doc?.currentRevision])

  const borderClass = accent === 'blue' ? 'border-blue-500/30' : 'border-violet-500/30'

  return (
    <div className={`bg-[#111114] border ${borderClass} rounded-xl overflow-hidden flex flex-col`}>
      {/* Pane Header */}
      <div className="px-4 py-3 border-b border-zinc-800/80 bg-zinc-900/40 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-zinc-100">{label}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
              {dbName}
            </span>
          </div>
          <p className="text-[11px] font-mono text-zinc-500">
            id: {snap.clientId ? snap.clientId.slice(0, 8) : '...'} | seq #{snap.lastServerSequence} | pending: {snap.pendingCount}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => engine.setOnline(!snap.online, workspaceId)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium border flex items-center gap-1 ${
              snap.online
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
            }`}
          >
            {snap.online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {snap.online ? 'Online' : 'Offline'}
          </button>
          <button
            disabled={!snap.online || snap.status === 'syncing'}
            onClick={() => void engine.syncNow(workspaceId)}
            className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-medium text-zinc-100 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${snap.status === 'syncing' ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      {/* Document Editor */}
      <div className="p-4 space-y-3 border-b border-zinc-800/80">
        {!doc ? (
          <p className="text-xs text-zinc-500 py-6 text-center">
            No document loaded. Click &ldquo;Reset Demo&rdquo; above to initialize.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>rev {doc.currentRevision}</span>
              {doc.dirty ? (
                <span className="text-amber-300">dirty (unpushed)</span>
              ) : (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> converged
                </span>
              )}
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => void engine.updateDocument(workspaceId, doc.id, { title }, false)}
              placeholder="Title"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => void engine.updateDocument(workspaceId, doc.id, { description }, false)}
              placeholder="Description"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-violet-500"
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onBlur={() => void engine.updateDocument(workspaceId, doc.id, { content }, false)}
              placeholder="Content"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-md p-2.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-violet-500"
            />
            <button
              onClick={() => void engine.updateDocument(workspaceId, doc.id, { title, description, content }, false)}
              className="px-3 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
            >
              Queue Local Edit
            </button>
          </>
        )}
      </div>

      {/* Operation Logs */}
      <div className="p-3 bg-[#0c0c0e] flex-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-2">
          Engine Log ({snap.logs.length})
        </p>
        <div className="h-36 overflow-y-auto space-y-1 font-mono text-[11px]">
          {snap.logs.length === 0 ? (
            <p className="text-zinc-600">No events yet.</p>
          ) : (
            snap.logs.map((l) => (
              <div
                key={l.id}
                className={
                  l.level === 'error'
                    ? 'text-rose-400'
                    : l.level === 'warn'
                      ? 'text-amber-300'
                      : l.level === 'success'
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                }
              >
                <span className="text-zinc-600">[{new Date(l.timestamp).toLocaleTimeString()}]</span>{' '}
                {l.message}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
