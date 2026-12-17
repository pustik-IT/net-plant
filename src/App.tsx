import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/AuthProvider'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageLoader } from '@/components/ui/misc'
import { isSupabaseConfigured } from '@/lib/supabase'
import LoginPage from '@/pages/LoginPage'
import SetupPage from '@/pages/SetupPage'
import NoOrgPage from '@/pages/NoOrgPage'
import { ResetPasswordDialog } from '@/features/auth/ResetPasswordDialog'

const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const BuildingsPage = lazy(() => import('@/pages/BuildingsPage'))
const BuildingDetailPage = lazy(() => import('@/pages/BuildingDetailPage'))
const FloorEditorPage = lazy(() => import('@/pages/FloorEditorPage'))
const InventoryPage = lazy(() => import('@/pages/InventoryPage'))
const ChannelPlannerPage = lazy(() => import('@/pages/ChannelPlannerPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const CatalogPage = lazy(() => import('@/pages/CatalogPage'))
const AnalyzerPage = lazy(() => import('@/pages/AnalyzerPage'))
const IpamPage = lazy(() => import('@/pages/IpamPage'))
const TopologyPage = lazy(() => import('@/pages/TopologyPage'))
const CostPage = lazy(() => import('@/pages/CostPage'))
const ReportsPage = lazy(() => import('@/pages/ReportsPage'))

function Protected() {
  const { session, loading, profile } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  // simpan tujuan (mis. tautan dari label QR) agar kembali ke sana setelah login
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (profile && !profile.organization_id) return <NoOrgPage />
  return <AppLayout />
}

export default function App() {
  if (!isSupabaseConfigured) return <SetupPage />
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<Protected />}>
            <Route index element={<DashboardPage />} />
            <Route path="buildings" element={<BuildingsPage />} />
            <Route path="buildings/:buildingId" element={<BuildingDetailPage />} />
            <Route path="floors/:floorId" element={<FloorEditorPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="channels" element={<ChannelPlannerPage />} />
            <Route path="analyzer" element={<AnalyzerPage />} />
            <Route path="ipam" element={<IpamPage />} />
            <Route path="cost" element={<CostPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="topology" element={<TopologyPage />} />
            <Route path="models" element={<CatalogPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ResetPasswordDialog />
    </BrowserRouter>
  )
}
