import { NavLink, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { useMe } from '../auth'
import { hasRole } from '../lib/rules'
import { resetDemo } from '../api/demoApi'
import { cx } from './ui'
import iconUrl from '../assets/icon.svg'

interface NavItem {
  to: string
  label: string
  icon: string
  badge?: number
}

export function Layout() {
  const me = useMe()
  const isFc = hasRole(me, 'financial_controller')
  const isAm = hasRole(me, 'accountmanager')

  const fcQueue = useQuery({ queryKey: ['expenses', 'fc-review'], queryFn: api.listForFcReview, enabled: isFc })
  const amQueue = useQuery({ queryKey: ['expenses', 'am-review'], queryFn: api.listForAmReview, enabled: isAm })

  const items: NavItem[] = [{ to: '/', label: 'Declaraties', icon: '🧾' }]
  if (isFc) items.push({ to: '/beoordelen', label: 'Beoordelen', icon: '✅', badge: fcQueue.data?.length })
  if (isAm) items.push({ to: '/accountmanager', label: 'Projectkosten', icon: '📁', badge: amQueue.data?.length })
  if (isAm || isFc) items.push({ to: '/projecten', label: 'Facturatie', icon: '📊' })
  if (isFc) items.push({ to: '/loonadministratie', label: 'Loon', icon: '💶' })
  if (isFc) items.push({ to: '/beheer', label: 'Beheer', icon: '⚙️' })

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      <header className="app-header no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2.5">
          <NavLink to="/" className="flex items-center gap-2 font-bold text-brand-700">
            <img src={iconUrl} alt="" className="h-7 w-7" />
            Declaraties
          </NavLink>
          <nav className="hidden gap-1 sm:flex">
            {items.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                end={i.to === '/'}
                className={({ isActive }) =>
                  cx('rounded-lg px-3 py-1.5 text-sm font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100')
                }
              >
                {i.label}
                {!!i.badge && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs text-white">{i.badge}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 md:inline">{me.full_name}</span>
            <NavLink to="/account" className="rounded-full bg-brand-100 px-2.5 py-1 font-semibold text-brand-700" aria-label="Account">
              {me.full_name
                .split(' ')
                .filter(Boolean)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase() || '?'}
            </NavLink>
          </div>
        </div>
        {api.mode === 'demo' && (
          <div className="bg-amber-50 px-4 py-1 text-center text-xs text-amber-800">
            Demo-modus: gegevens staan alleen in deze browser.{' '}
            <button
              className="underline"
              onClick={() => {
                resetDemo()
                api.signOut()
              }}
            >
              Demo opnieuw beginnen
            </button>
          </div>
        )}
      </header>

      <main className="print-full mx-auto max-w-5xl px-4 py-4">
        <Outlet />
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        <div className="flex">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.to === '/'}
              className={({ isActive }) =>
                cx('relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-brand-700' : 'text-slate-500')
              }
            >
              <span className="text-lg leading-none" aria-hidden>
                {i.icon}
              </span>
              {i.label}
              {!!i.badge && (
                <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{i.badge}</span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
