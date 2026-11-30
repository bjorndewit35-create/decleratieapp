import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { api } from '../api'
import { ExpenseSummary } from '../components/ExpenseRow'
import { ReceiptGallery } from '../components/Receipts'
import { AmActions } from '../components/ReviewActions'
import { Card, Empty, ErrorBox, Loading, PageTitle } from '../components/ui'
import { useLookup } from '../hooks'
import { formatEuro, round2 } from '../lib/rules'
import type { Expense } from '../lib/types'

export function AmReview() {
  const q = useQuery({ queryKey: ['expenses', 'am-review'], queryFn: api.listForAmReview })
  const lookup = useLookup()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)

  const groups = useMemo(() => {
    const m = new Map<string, Expense[]>()
    for (const e of q.data ?? []) {
      const k = e.project_id ?? 'geen'
      m.set(k, [...(m.get(k) ?? []), e])
    }
    return [...m.entries()].sort(([a], [b]) =>
      (lookup.project(a)?.project_number ?? '').localeCompare(lookup.project(b)?.project_number ?? ''),
    )
  }, [q.data, lookup])

  const toggle = (ids: string[], on: boolean) =>
    setSelected((s) => {
      const n = new Set(s)
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)))
      return n
    })
  const selectedIds = [...selected].filter((id) => q.data?.some((e) => e.id === id))
  const selectedTotal = round2((q.data ?? []).filter((e) => selected.has(e.id)).reduce((s, e) => s + e.amount, 0))

  return (
    <div>
      <PageTitle>Projectkosten beoordelen</PageTitle>
      <p className="mb-4 text-sm text-slate-600">
        Deze kosten zijn goedgekeurd door de financial controller. Geef aan of ze aan de klant worden doorbelast.
      </p>
      <ErrorBox error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : groups.length === 0 ? (
        <Empty>Er staan geen projectkosten voor je klaar.</Empty>
      ) : (
        <div className="space-y-4">
          {groups.map(([projectId, list]) => {
            const p = lookup.project(projectId)
            const allOn = list.every((e) => selected.has(e.id))
            return (
              <Card key={projectId} className="overflow-hidden">
                <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2">
                  <input
                    type="checkbox"
                    aria-label="Project selecteren"
                    className="h-5 w-5 accent-brand-600"
                    checked={allOn}
                    onChange={(e) => toggle(list.map((x) => x.id), e.target.checked)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{p?.project_number ?? 'Zonder project'}</div>
                    <div className="truncate text-xs text-slate-500">
                      {p?.name} · {p?.client}
                    </div>
                  </div>
                  <div className="text-sm font-semibold tabular-nums">{formatEuro(round2(list.reduce((s, e) => s + e.amount, 0)))}</div>
                </div>
                <div className="divide-y divide-slate-100">
                  {list.map((e) => (
                    <div key={e.id}>
                      <div className="flex items-start gap-3 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Selecteren"
                          className="mt-3 h-5 w-5 shrink-0 accent-brand-600"
                          checked={selected.has(e.id)}
                          onChange={(ev) => toggle([e.id], ev.target.checked)}
                        />
                        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                          <ExpenseSummary e={e} showEmployee />
                        </button>
                      </div>
                      {open === e.id && (
                        <div className="space-y-3 bg-slate-50 px-4 py-3 pl-12">
                          {e.expense_type === 'kilometers' && (
                            <div className="text-sm">
                              {e.from_address} → {e.to_address} {e.round_trip && '(retour)'}
                            </div>
                          )}
                          <ReceiptGallery expenseId={e.id} />
                          <AmActions ids={[e.id]} onDone={() => setOpen(null)} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )
          })}

          {selectedIds.length > 0 && (
            <div className="sticky bottom-20 sm:bottom-4">
              <Card className="space-y-2 p-3 shadow-lg">
                <div className="text-sm">
                  {selectedIds.length} geselecteerd · <strong>{formatEuro(selectedTotal)}</strong>
                </div>
                <AmActions ids={selectedIds} onDone={() => setSelected(new Set())} />
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
