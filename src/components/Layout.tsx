import { NavLink, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { useMe } from '../auth'
import { hasRole } from '../lib/rules'
import { resetDemo } from '../api/demoApi'
import { cx } from './ui'
import logoUrl from '../assets/logo-hoevenaars.svg'
import { CheckIcon, EuroIcon, FolderIcon, GearIcon, InvoiceIcon, ReceiptIcon } from './icons'
import type { ReactNode } from 'react'

interface NavItem {
  to: string
  label: string
  icon: ReactNode
  badge?: number
}

export function Layout() {
  const me = useMe()
  const isFc = hasRole(me, 'financial_controller')
  const isAm = hasRole(me, 'accountmanager')

  const fcQueue = useQuery({ queryKey: ['expenses', 'fc-review'], queryFn: api.listForFcReview, enabled: isFc })
  const amQueue = useQuery({ queryKey: ['expenses', 'am-review'], queryFn: api.listForAmReview, enabled: isAm })

  const items: NavItem[] = [{ to: '/', label: 'Declaraties', icon: <ReceiptIcon /> }]
  if (isFc) items.push({ to: '/beoordelen', label: 'Beoordelen', icon: <CheckIcon />, badge: fcQueue.data?.length })
  if (isAm) items.push({ to: '/accountmanager', label: 'Projectkosten', icon: <FolderIcon />, badge: amQueue.data?.length })
  if (isAm || isFc) items.push({ to: '/projecten', label: 'Facturatie', icon: <InvoiceIcon /> })
  if (isFc) items.push({ to: '/loonadministratie', label: 'Loon', icon: <EuroIcon /> })
  if (isFc) items.push({ to: '/beheer', label: 'Beheer', icon: <GearIcon /> })

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      <header className="app-header no-print sticky top-0 z-30 bg-ink pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2.5">
          <NavLink to="/" className="flex shrink-0 items-center gap-3" aria-label="Declaraties, naar het overzicht">
            <img src={logoUrl} alt="Hoevenaars" className="h-8 w-auto" />
            <span className="hidden font-label text-lg font-semibold tracking-wide text-white/80 uppercase lg:inline">Declaraties</span>
          </NavLink>
          <nav className="hidden gap-1 sm:flex">
            {items.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                end={i.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'rounded-md px-3 py-1.5 font-label text-base font-semibold tracking-wide',
                    isActive ? 'bg-white/10 text-arctic' : 'text-white/75 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                {i.label}
                {!!i.badge && <span className="ml-1.5 rounded-full bg-arctic px-1.5 font-sans text-xs font-bold text-ink">{i.badge}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-white/75 md:inline">{me.full_name}</span>
            <NavLink to="/account" className="rounded-full bg-arctic px-2.5 py-1 font-tektur font-semibold text-ink" aria-label="Account">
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
        <div className="brand-line" />
        {api.mode === 'demo' && (
          <div className="bg-amber-50 px-4 py-1 text-center text-xs text-amber-900">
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

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 bg-ink pb-[env(safe-area-inset-bottom)] sm:hidden">
        <div className="brand-line" />
        <div className="flex">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.to === '/'}
              className={({ isActive }) =>
                cx(
                  'relative flex min-w-0 flex-1 flex-col items-center gap-1 pt-2 pb-1.5 font-label text-[13px] leading-none font-semibold tracking-wide',
                  isActive ? 'text-arctic' : 'text-white/70',
                )
              }
            >
              <span aria-hidden>{i.icon}</span>
              <span className="max-w-full truncate px-0.5">{i.label}</span>
              {!!i.badge && (
                <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-arctic px-1.5 font-sans text-[10px] font-bold text-ink">{i.badge}</span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
