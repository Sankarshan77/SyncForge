import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from './components/layout/AppShell'
import { AuthPage } from './features/auth/AuthPage'
import { ConflictsPage } from './features/conflicts/ConflictsPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { DevicesPage } from './features/devices/DevicesPage'
import { DocumentsPage } from './features/documents/DocumentsPage'
import { SyncHistoryPage } from './features/history/SyncHistoryPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { SyncLabPage } from './features/sync-lab/SyncLabPage'
import { WorkspacesPage } from './features/workspaces/WorkspacesPage'
import { useAuthStore } from './stores/authStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5_000,
    },
  },
})

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken)
  if (!accessToken) {
    return <Navigate to="/auth" replace />
  }
  return <>{children}</>
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="workspaces" element={<WorkspacesPage />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="devices" element={<DevicesPage />} />
            <Route path="conflicts" element={<ConflictsPage />} />
            <Route path="history" element={<SyncHistoryPage />} />
            <Route path="lab" element={<SyncLabPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
