import { Link } from 'react-router-dom'
import type { Expense } from '../lib/types'
import { TYPE_LABELS, formatDate, formatEuro, formatKm } from '../lib/rules'
import { useLookup } from '../hooks'
import { StatusBadge } from './ui'

export const TYPE_ICONS: Record<Expense['expense_type'], string> = {
  kilometers: '🚗',
  maaltijd: '🍽️',
  intermediair: '🧾',
  parkeren_prive: '🅿️',
  parkeren_zaak: '🅿️',
}

export function ExpenseSummary({ e, showEmployee }: { e: Expense; showEmployee?: boolean }) {
  const lookup = useLookup()
  const project = lookup.project(e.project_id)
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-lg" aria-hidden>
        {TYPE_ICONS[e.expense_type]}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900">{e.description || TYPE_LABELS[e.expense_type]}</div>
            <div className="text-xs text-slate-500">
              {TYPE_LABELS[e.expense_type]} · {formatDate(e.expense_date)}
              {showEmployee && <> · {lookup.person(e.employee_id)?.full_name ?? '…'}</>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-semibold tabular-nums">{formatEuro(e.amount)}</div>
            {e.expense_type === 'kilometers' && e.km_declared != null && (
              <div className="text-xs text-slate-500">{formatKm(e.km_declared)}</div>
            )}
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={e.status} />
          {project && <span className="text-xs text-slate-500">{project.project_number}</span>}
          {e.recharge && <span className="text-xs font-medium text-brand-600">Doorbelasten</span>}
        </div>
      </div>
    </div>
  )
}

export function ExpenseRow({ e, showEmployee }: { e: Expense; showEmployee?: boolean }) {
  return (
    <Link to={`/declaratie/${e.id}`} className="block px-4 py-3 hover:bg-slate-50">
      <ExpenseSummary e={e} showEmployee={showEmployee} />
    </Link>
  )
}
