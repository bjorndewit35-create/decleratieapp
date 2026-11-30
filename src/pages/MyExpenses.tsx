import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { PlusIcon } from '../components/icons'
import { ExpenseRow } from '../components/ExpenseRow'
import { Card, Empty, ErrorBox, Loading, PageTitle, cx } from '../components/ui'
import { EDITABLE, FC_APPROVED, formatEuro } from '../lib/rules'

const FILTERS = [
  { key: 'alle', label: 'Alle' },
  { key: 'open', label: 'Actie nodig' },
  { key: 'ingediend', label: 'Ingediend' },
  { key: 'goedgekeurd', label: 'Goedgekeurd' },
] as const

export function MyExpenses() {
  const q = useQuery({ queryKey: ['expenses', 'mine'], queryFn: api.listMyExpenses })
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('alle')

  const list = useMemo(() => {
    const all = q.data ?? []
    if (filter === 'open') return all.filter((e) => EDITABLE.includes(e.status))
    if (filter === 'ingediend') return all.filter((e) => e.status === 'ingediend')
    if (filter === 'goedgekeurd') return all.filter((e) => FC_APPROVED.includes(e.status))
    return all
  }, [q.data, filter])

  const pending = (q.data ?? []).filter((e) => e.status === 'ingediend').reduce((s, e) => s + e.amount, 0)
  const rejected = (q.data ?? []).filter((e) => e.status === 'afgekeurd_fc').length

  return (
    <div>
      <PageTitle>Mijn declaraties</PageTitle>

      <Link
        to="/nieuw"
        className="mb-4 block overflow-hidden rounded-lg bg-ink text-white transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span className="flex items-center justify-center gap-2 px-4 py-4 font-tektur text-base font-semibold">
          <PlusIcon className="h-5 w-5 text-arctic" /> Nieuwe declaratie
        </span>
        <span className="brand-line block" />
      </Link>

      {(pending > 0 || rejected > 0) && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <Card className="p-3">
            <div className="text-xs text-slate-500">In behandeling</div>
            <div className="font-tektur text-lg font-semibold tabular-nums">{formatEuro(pending)}</div>
          </Card>
          <Card className={cx('p-3', rejected > 0 && 'border-red-200 bg-red-50')}>
            <div className="text-xs text-slate-500">Afgekeurd</div>
            <div className="font-tektur text-lg font-semibold">{rejected}</div>
          </Card>
        </div>
      )}

      <div className="mb-3 flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cx(
              'shrink-0 rounded-full px-3 py-1.5 text-sm font-medium',
              filter === f.key ? 'bg-ink text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <ErrorBox error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>Nog geen declaraties{filter !== 'alle' && ' in deze selectie'}.</Empty>
      ) : (
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {list.map((e) => (
            <ExpenseRow key={e.id} e={e} />
          ))}
        </Card>
      )}
    </div>
  )
}
