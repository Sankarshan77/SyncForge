import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileText,
  FlaskConical,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { apiClient } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import { useSyncEngine } from '../../hooks/useSyncEngine'

export function AppShell() {
  const { user, currentWorkspaceId, setCurrentWorkspaceId, logout } = useAuthStore()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: apiClient.listWorkspaces,
  })

  useEffect(() => {
    if (workspaces.length > 0 && (!currentWorkspaceId || !workspaces.some((w) => w.id === currentWorkspaceId))) {
      setCurrentWorkspaceId(workspaces[0].id)
    }
  }, [workspaces, currentWorkspaceId, setCurrentWorkspaceId])

  const { engine, snapshot } = useSyncEngine(currentWorkspaceId)

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/workspaces', label: 'Workspaces', icon: FolderKanban },
    { to: '/documents', label: 'Documents', icon: FileText },
    { to: '/devices', label: 'Devices', icon: Cpu },
    {
      to: '/conflicts',
      label: 'Conflicts',
      icon: AlertTriangle,
      badge: snapshot.openConflictCount > 0 ? snapshot.openConflictCount : undefined,
    },
    { to: '/history', label: 'Sync History', icon: History },
    { to: '/lab', label: 'Sync Lab', icon: FlaskConical, accent: true },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const handleLogout = () => {
    logout()
    navigate('/auth')
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 bg-[#0d0d10] border-r border-zinc-800/80 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center shadow-sm">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-semibold text-sm tracking-tight text-zinc-100">SyncForge</span>
              <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                v1
              </span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-zinc-400 hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-zinc-800/90 text-white border border-zinc-700/60'
                      : item.accent
                        ? 'text-violet-300 hover:bg-violet-500/10 hover:text-violet-200 border border-transparent'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* User profile footer */}
        <div className="p-3 border-t border-zinc-800/80">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-zinc-900/60 border border-zinc-800/60">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-200 truncate">{user?.name ?? 'User'}</p>
              <p className="text-[11px] text-zinc-500 truncate">{user?.email ?? ''}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-14 px-4 lg:px-6 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-sm flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-zinc-800 text-zinc-400 hover:text-zinc-100"
            >
              <Menu className="w-4 h-4" />
            </button>

            <select
              value={currentWorkspaceId ?? ''}
              onChange={(e) => setCurrentWorkspaceId(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-200 focus:outline-none focus:border-violet-500/60 max-w-[200px]"
            >
              {workspaces.length === 0 && <option value="">No workspace</option>}
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>

            <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-zinc-900/80 border border-zinc-800/80 w-64">
              <Search className="w-3.5 h-3.5 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter documents..."
                className="bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none w-full"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Network toggle */}
            <button
              onClick={() => engine.setOnline(!snapshot.online, currentWorkspaceId ?? undefined)}
              title="Toggle simulated offline/online transport"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                snapshot.online
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-300 border-rose-500/25 hover:bg-rose-500/20'
              }`}
            >
              {snapshot.online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{snapshot.online ? 'Online' : 'Offline'}</span>
            </button>

            {/* Sync status pill */}
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs">
              {snapshot.status === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />
              ) : snapshot.openConflictCount > 0 ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="font-mono text-zinc-300">
                seq #{snapshot.lastServerSequence}
              </span>
              {snapshot.pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-violet-500/20 text-violet-300 font-mono text-[11px]">
                  {snapshot.pendingCount} pending
                </span>
              )}
            </div>

            <button
              onClick={() => currentWorkspaceId && void engine.syncNow(currentWorkspaceId)}
              disabled={!currentWorkspaceId || !snapshot.online || snapshot.status === 'syncing'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${snapshot.status === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <Outlet context={{ searchQuery }} />
        </main>
      </div>
    </div>
  )
}
