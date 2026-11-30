import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useMemo, useState } from 'react'
import { api } from '../api'
import { ExpenseRow } from '../components/ExpenseRow'
import { Button, Card, Empty, ErrorBox, Loading, PageTitle, Pill, Sheet, cx } from '../components/ui'
import { CAN_PRINT } from '../env'
import { useExpenseTypes, useProfiles, useProjects } from '../hooks'
import { downloadLoketCsv, downloadPayrollExcel } from '../lib/exports'
import { TYPE_LABELS, TYPE_ORDER, formatEuro, formatKm, formatPeriod, openPeriod, payrollSummary, shiftPeriod } from '../lib/rules'

export function Payroll() {
  const periods = useQuery({ queryKey: ['periods'], queryFn: api.listPeriods })
  const closed = (periods.data ?? []).map((p) => p.period)
  const [period, setPeriod] = useState<string | null>(null)
  const current = period ?? openPeriod(closed)
  const q = useQuery({ queryKey: ['expenses', 'payroll', current], queryFn: () => api.listPayroll(current) })
  const profiles = useProfiles()
  const types = useExpenseTypes()
  const projects = useProjects()
  const qc = useQueryClient()
  const [expanded, setExpanded] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [confirmClose, setConfirmClose] = useState(false)

  const summary = useMemo(() => payrollSummary(q.data ?? [], profiles.data ?? []), [q.data, profiles.data])
  const isClosed = closed.includes(current)
  const typeName = (c: string) => types.data?.find((t) => t.code === c)?.name ?? TYPE_LABELS[c as keyof typeof TYPE_LABELS]
  const missingNumbers = summary.rows.filter((r) => !r.employee.employee_number).length
  const missingComponents = TYPE_ORDER.filter((c) => summary.totals[c] && !types.data?.find((t) => t.code === c)?.payroll_component).length

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageTitle
        actions={
          <>
            <Button
              variant="secondary"
              disabled={!summary.rows.length || busy}
              onClick={() => run(() => downloadLoketCsv(summary, types.data ?? [], current))}
            >
              CSV voor Loket
            </Button>
            <Button
              variant="secondary"
              disabled={!summary.rows.length || busy}
              onClick={() =>
                run(() => downloadPayrollExcel(q.data ?? [], summary, types.data ?? [], profiles.data ?? [], projects.data ?? [], current))
              }
            >
              Excel
            </Button>
            {CAN_PRINT && (
              <Button variant="secondary" disabled={!summary.rows.length} onClick={() => window.print()}>
                PDF / printen
              </Button>
            )}
          </>
        }
      >
        Loonadministratie
      </PageTitle>

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" aria-label="Vorige maand" onClick={() => setPeriod(shiftPeriod(current, -1))}>
            ‹
          </Button>
          <div className="min-w-36 text-center font-semibold capitalize">{formatPeriod(current)}</div>
          <Button variant="ghost" aria-label="Volgende maand" onClick={() => setPeriod(shiftPeriod(current, 1))}>
            ›
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {isClosed ? <Pill tone="slate">Afgesloten</Pill> : <Pill tone="green">Open</Pill>}
          <Button
            variant="ghost"
            busy={busy}
            onClick={() =>
              isClosed
                ? run(async () => {
                    await api.reopenPeriod(current)
                    await qc.invalidateQueries({ queryKey: ['periods'] })
                  })
                : setConfirmClose(true)
            }
          >
            {isClosed ? 'Heropenen' : 'Maand afsluiten'}
          </Button>
        </div>
      </div>
      <h2 className="mb-2 hidden text-lg font-semibold capitalize print:block">Declaraties {formatPeriod(current)}</h2>

      <ErrorBox error={error ?? q.error} />
      {(missingNumbers > 0 || missingComponents > 0) && (
        <div className="no-print mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {missingNumbers > 0 && <div>{missingNumbers} medewerker(s) zonder personeelsnummer.</div>}
          {missingComponents > 0 && <div>Niet alle declaratiesoorten hebben een Loket-looncomponent (zie Beheer → Instellingen).</div>}
        </div>
      )}

      <div className={cx('mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4', q.isLoading && 'invisible')}>
        <Card className="p-3">
          <div className="text-xs text-slate-500">Totaal uit te betalen</div>
          <div className="font-tektur text-lg font-semibold tabular-nums">{formatEuro(summary.total)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-slate-500">Medewerkers</div>
          <div className="font-tektur text-lg font-semibold">{summary.rows.length}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-slate-500">Declaraties</div>
          <div className="font-tektur text-lg font-semibold">{summary.rows.reduce((s, r) => s + r.count, 0)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-slate-500">Kilometers</div>
          <div className="font-tektur text-lg font-semibold">{formatKm(summary.km)}</div>
        </Card>
      </div>

      {q.isLoading ? (
        <Loading />
      ) : summary.rows.length === 0 ? (
        <Empty>Geen goedgekeurde declaraties in {formatPeriod(current)}.</Empty>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="min-w-40 px-3 py-2">Medewerker</th>
                {TYPE_ORDER.map((c) => (
                  <th key={c} className="px-3 py-2 text-right">
                    {typeName(c)}
                  </th>
                ))}
                <th className="px-3 py-2 text-right">Totaal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.rows.map((r) => (
                <Fragment key={r.employee.id}>
                  <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setExpanded(expanded === r.employee.id ? null : r.employee.id)}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.employee.full_name}</div>
                      <div className="text-xs text-slate-500">
                        {r.employee.employee_number ?? 'geen personeelsnr'} · {r.count} decl.
                        {r.km > 0 && <> · {formatKm(r.km)}</>}
                      </div>
                    </td>
                    {TYPE_ORDER.map((c) => (
                      <td key={c} className="px-3 py-2 text-right tabular-nums">
                        {r.totals[c] ? formatEuro(r.totals[c]) : <span className="text-slate-300">–</span>}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatEuro(r.total)}</td>
                  </tr>
                  {expanded === r.employee.id && (
                    <tr className="no-print">
                      <td colSpan={TYPE_ORDER.length + 2} className="bg-slate-50 p-0">
                        <div className="divide-y divide-slate-100">
                          {(q.data ?? [])
                            .filter((e) => e.employee_id === r.employee.id)
                            .map((e) => (
                              <ExpenseRow key={e.id} e={e} />
                            ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 font-semibold">
              <tr>
                <td className="px-3 py-2">Totaal</td>
                {TYPE_ORDER.map((c) => (
                  <td key={c} className="px-3 py-2 text-right tabular-nums">
                    {formatEuro(summary.totals[c])}
                  </td>
                ))}
                <td className="px-3 py-2 text-right tabular-nums">{formatEuro(summary.total)}</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      )}
      <Sheet open={confirmClose} onClose={() => setConfirmClose(false)} title={`${formatPeriod(current)} afsluiten`}>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Het overzicht van deze maand verandert daarna niet meer. Declaraties die je hierna goedkeurt, vallen in de volgende maand.
            Je kunt de maand later heropenen.
          </p>
          <Button
            className="w-full"
            busy={busy}
            onClick={() =>
              run(async () => {
                // Op deze maand blijven staan, ook al schuift de open periode door
                setPeriod(current)
                await api.closePeriod(current)
                await qc.invalidateQueries({ queryKey: ['periods'] })
                setConfirmClose(false)
              })
            }
          >
            Maand afsluiten
          </Button>
        </div>
      </Sheet>
    </div>
  )
}
