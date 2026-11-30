import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { ExpenseSummary } from '../components/ExpenseRow'
import { ReceiptGallery } from '../components/Receipts'
import { FcActions } from '../components/ReviewActions'
import { Card, Empty, ErrorBox, Loading, PageTitle } from '../components/ui'
import { useLookup } from '../hooks'
import { deviatesFromRoute, formatEuro, formatKm, round2 } from '../lib/rules'

export function FcReview() {
  const q = useQuery({ queryKey: ['expenses', 'fc-review'], queryFn: api.listForFcReview })
  const lookup = useLookup()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)

  const list = useMemo(
    () =>
      [...(q.data ?? [])].sort(
        (a, b) =>
          (lookup.person(a.employee_id)?.full_name ?? '').localeCompare(lookup.person(b.employee_id)?.full_name ?? '', 'nl') ||
          a.expense_date.localeCompare(b.expense_date),
      ),
    [q.data, lookup],
  )
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const selectedIds = [...selected].filter((id) => list.some((e) => e.id === id))
  const selectedTotal = round2(list.filter((e) => selected.has(e.id)).reduce((s, e) => s + e.amount, 0))

  return (
    <div>
      <PageTitle>Te beoordelen</PageTitle>
      <p className="mb-4 text-sm text-slate-600">
        Goedgekeurde declaraties gaan mee in de loonadministratie van deze maand. Projectkosten gaan daarna door naar de
        accountmanager voor doorbelasting.
      </p>
      <ErrorBox error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>Er zijn geen declaraties om te beoordelen. 🎉</Empty>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between px-1 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand-600"
                checked={selectedIds.length === list.length}
                onChange={(e) => setSelected(new Set(e.target.checked ? list.map((x) => x.id) : []))}
              />
              Alles selecteren
            </label>
            <span className="text-slate-500">{list.length} declaraties</span>
          </div>
          <Card className="divide-y divide-slate-100 overflow-hidden">
            {list.map((e) => (
              <div key={e.id}>
                <div className="flex items-start gap-3 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Selecteren"
                    className="mt-3 h-5 w-5 shrink-0 accent-brand-600"
                    checked={selected.has(e.id)}
                    onChange={() => toggle(e.id)}
                  />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                    <ExpenseSummary e={e} showEmployee />
                  </button>
                </div>
                {open === e.id && (
                  <div className="space-y-3 bg-slate-50 px-4 py-3 pl-12 text-sm">
                    {e.expense_type === 'kilometers' && (
                      <div>
                        {e.from_address} → {e.to_address} {e.round_trip && '(retour)'}
                        <div className="text-xs text-slate-500">
                          Kortste route {e.km_calculated != null ? formatKm(e.km_calculated) : 'onbekend'} enkele reis · gedeclareerd{' '}
                          {formatKm(e.km_declared ?? 0)}
                        </div>
                        {deviatesFromRoute(e) && (
                          <div className="mt-1 rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">
                            Wijkt af van de route: {e.km_deviation_reason}
                          </div>
                        )}
                      </div>
                    )}
                    {e.project_id && (
                      <div className="text-xs text-slate-600">
                        Project {lookup.project(e.project_id)?.project_number} · AM {lookup.person(e.account_manager_id)?.full_name}
                      </div>
                    )}
                    <ReceiptGallery expenseId={e.id} />
                    <div className="flex items-center justify-between gap-2">
                      <Link to={`/declaratie/${e.id}`} className="text-brand-600 underline">
                        Details
                      </Link>
                      <FcActions ids={[e.id]} compact onDone={() => setOpen(null)} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </Card>

          {selectedIds.length > 0 && (
            <div className="sticky bottom-20 mt-4 sm:bottom-4">
              <Card className="space-y-2 p-3 shadow-lg">
                <div className="text-sm">
                  {selectedIds.length} geselecteerd · <strong>{formatEuro(selectedTotal)}</strong>
                </div>
                <FcActions ids={selectedIds} onDone={() => setSelected(new Set())} />
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}
