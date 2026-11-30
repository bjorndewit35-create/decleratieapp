import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { IS_ARTIFACT } from './env'
import { AuthProvider, useAuth } from './auth'
import { Layout } from './components/Layout'
import { Loading } from './components/ui'
import { hasRole } from './lib/rules'
import type { Role } from './lib/types'
import { Account, SetPassword } from './pages/Account'
import { Admin } from './pages/Admin'
import { AmReview } from './pages/AmReview'
import { ExpenseDetail } from './pages/ExpenseDetail'
import { ChooseType, ExpenseForm } from './pages/ExpenseForm'
import { FcReview } from './pages/FcReview'
import { Login } from './pages/Login'
import { MyExpenses } from './pages/MyExpenses'
import { Payroll } from './pages/Payroll'
import { ProjectOverview } from './pages/ProjectOverview'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
})

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useAuth()
  if (!roles.some((r) => hasRole(profile, r))) return <Navigate to="/" replace />
  return children
}

function AppRoutes() {
  const { profile, loading } = useAuth()
  if (loading) return <Loading />
  if (!profile) return <Login />
  if (!profile.active) return <div className="p-8 text-center text-slate-600">Je account is gedeactiveerd.</div>

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MyExpenses />} />
        <Route path="nieuw" element={<ChooseType />} />
        <Route path="nieuw/:type" element={<ExpenseForm />} />
        <Route path="declaratie/:id" element={<ExpenseDetail />} />
        <Route path="declaratie/:id/bewerken" element={<ExpenseForm />} />
        <Route path="account" element={<Account />} />
        <Route path="wachtwoord" element={<SetPassword />} />
        <Route
          path="beoordelen"
          element={
            <RequireRole roles={['financial_controller']}>
              <FcReview />
            </RequireRole>
          }
        />
        <Route
          path="loonadministratie"
          element={
            <RequireRole roles={['financial_controller']}>
              <Payroll />
            </RequireRole>
          }
        />
        <Route
          path="beheer"
          element={
            <RequireRole roles={['financial_controller']}>
              <Admin />
            </RequireRole>
          }
        />
        <Route
          path="accountmanager"
          element={
            <RequireRole roles={['accountmanager']}>
              <AmReview />
            </RequireRole>
          }
        />
        <Route
          path="projecten"
          element={
            <RequireRole roles={['accountmanager', 'financial_controller']}>
              <ProjectOverview />
            </RequireRole>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

// In een artifact kan de app geen eigen adressen gebruiken: navigatie blijft in het geheugen.
const Router = IS_ARTIFACT ? MemoryRouter : BrowserRouter

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  )
}
