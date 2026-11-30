import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { api } from '../api'
import { useMe } from '../auth'
import { ExpenseRow } from '../components/ExpenseRow'
import { ProjectPicker } from '../components/ProjectPicker'
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, PageTitle, Sheet } from '../components/ui'
import { useExpenseMutation, useExpenseTypes, useLookup, useProjects } from '../hooks'
import { downloadProjectExcel } from '../lib/exports'
import { formatEuro, hasRole, projectOverview } from '../lib/rules'
import { CAN_PRINT } from '../env'

const firstOfMonth = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() - 1, 1).toLocaleDateString('sv-SE')
}
const today = () => new Date().toLocaleDateString('sv-SE')

export function ProjectOverview() {
  const me = useMe()
  const projects = useProjects()
  const types = useExpenseTypes()
  const lookup = useLookup()
  const [projectId, setProjectId] = useState<string | null>(null)
  const [from, setFrom] = useState(firstOfMonth())
  const [to, setTo] = useState(today())
  const [invoicing, setInvoicing] = useState(false)
  const [reference, setReference] = useState('')
  const [exportError, setExportError] = useState<unknown>(null)

  const mine = useMemo(
    () => (projects.data ?? []).filter((p) => hasRole(me, 'financial_controller') || p.account_manager_id === me.id),
    [projects.data, me],
  )
  const project = mine.find((p) => p.id === projectId) ?? null

  const q = useQuery({
    queryKey: ['expenses', 'project', projectId, from, to],
    queryFn: () => api.listProjectExpenses(projectId!, from, to),
    enabled: !!projectId,
  })
  const overview = useMemo(() => projectOverview(q.data ?? [], lookup.people), [q.data, lookup.people])
  const toInvoice = (q.data ?? []).filter((e) => e.status === 'am_goedgekeurd' && e.recharge)
  const canInvoice = toInvoice.some((e) => e.account_manager_id === me.id) || hasRole(me, 'financial_controller')
  const invoice = useExpenseMutation((ids: string[], ref: string) => api.markInvoiced(ids, ref))

  return (
    <div>
      <PageTitle
        actions={
          project && (
            <>
              <Button
                variant="secondary"
                disabled={!q.data?.length}
                onClick={() => downloadProjectExcel(project, overview, types.data ?? [], from, to).catch(setExportError)}
              >
                Excel
              </Button>
              {CAN_PRINT && (
                <Button variant="secondary" disabled={!q.data?.length} onClick={() => window.print()}>
                  PDF / printen
                </Button>
              )}
            </>
          )
        }
      >
        Projectkosten voor facturatie
      </PageTitle>

      <Card className="no-print mb-4 grid grid-cols-1 gap-3 p-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Project">
          <ProjectPicker projects={mine} value={projectId} onChange={(p) => setProjectId(p?.id ?? null)} />
        </Field>
        <Field label="Van">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Tot en met">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </Card>

      {!project ? (
        <Empty>Kies een project om te zien welke kosten er door wie zijn gemaakt.</Empty>
      ) : q.isLoading ? (
        <Loading />
      ) : (
        <>
          <div className="mb-1 hidden print:block">
            <h2 className="font-tektur text-lg font-semibold">
              {project.project_number} · {project.name}
            </h2>
            <div className="text-sm">
              Klant: {project.client} · periode {from} t/m {to}
            </div>
          </div>
          <ErrorBox error={q.error ?? exportError} />
          <div className="mb-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            <Card className="p-3">
              <div className="text-xs text-slate-500">Totaal gemaakt</div>
              <div className="font-tektur text-lg font-semibold tabular-nums">{formatEuro(overview.total)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-slate-500">Door te belasten</div>
              <div className="font-tektur text-lg font-semibold tabular-nums">{formatEuro(overview.rechargeTotal)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs text-slate-500">Nog te factureren</div>
              <div className="font-tektur text-lg font-semibold tabular-nums text-brand-700">{formatEuro(overview.openToInvoice)}</div>
            </Card>
          </div>

          {overview.groups.length === 0 ? (
            <Empty>Geen goedgekeurde kosten op dit project in deze periode.</Empty>
          ) : (
            <div className="space-y-4">
              {overview.groups.map((g) => (
                <Card key={g.employee.id} className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2">
                    <div className="font-semibold">{g.employee.full_name}</div>
                    <div className="text-right text-sm">
                      <div className="font-semibold tabular-nums">{formatEuro(g.total)}</div>
                      <div className="text-xs text-slate-500">doorbelasten {formatEuro(g.rechargeTotal)}</div>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {g.expenses.map((e) => (
                      <ExpenseRow key={e.id} e={e} />
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}

          {canInvoice && toInvoice.length > 0 && (
            <div className="no-print mt-4">
              <Button className="w-full" onClick={() => setInvoicing(true)}>
                {toInvoice.length} kostenpost(en) markeren als gefactureerd ({formatEuro(overview.openToInvoice)})
              </Button>
            </div>
          )}
          <Sheet open={invoicing} onClose={() => setInvoicing(false)} title="Markeren als gefactureerd">
            <div className="space-y-3">
              <Field label="Factuurnummer (optioneel)">
                <Input value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
              <ErrorBox error={invoice.error} />
              <Button
                className="w-full"
                busy={invoice.isPending}
                onClick={async () => {
                  await invoice.mutateAsync([toInvoice.map((e) => e.id), reference])
                  setInvoicing(false)
                  setReference('')
                }}
              >
                Bevestigen
              </Button>
            </div>
          </Sheet>
        </>
      )}
    </div>
  )
}
