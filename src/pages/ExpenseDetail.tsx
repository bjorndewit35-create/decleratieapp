import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useMe } from '../auth'
import { TYPE_ICONS } from '../components/ExpenseRow'
import { ReceiptGallery } from '../components/Receipts'
import { AmActions, FcActions } from '../components/ReviewActions'
import { Button, Card, ErrorBox, Loading, PageTitle, StatusBadge } from '../components/ui'
import { useExpenseMutation, useLookup } from '../hooks'
import { EDITABLE, TYPE_LABELS, formatDate, formatEuro, formatKm, formatPeriod, hasRole } from '../lib/rules'

const ACTIONS: Record<string, string> = {
  aangemaakt: 'Aangemaakt',
  ingediend: 'Ingediend',
  goedgekeurd_fc: 'Goedgekeurd door financial controller',
  afgekeurd_fc: 'Afgekeurd door financial controller',
  goedgekeurd_am_doorbelasten: 'Accountmanager: akkoord, doorbelasten',
  goedgekeurd_am_niet_doorbelasten: 'Accountmanager: akkoord, niet doorbelasten',
  afgekeurd_am: 'Accountmanager: afgekeurd (niet doorbelasten)',
  gefactureerd: 'Gefactureerd aan klant',
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === '') return null
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  )
}

export function ExpenseDetail() {
  const { id } = useParams()
  const me = useMe()
  const lookup = useLookup()
  const q = useQuery({ queryKey: ['expense', id], queryFn: () => api.getExpense(id!) })
  const audit = useQuery({ queryKey: ['audit', id], queryFn: () => api.listAudit(id!) })
  const submit = useExpenseMutation((eid: string) => api.submitExpense(eid))

  if (q.isLoading) return <Loading />
  const e = q.data
  if (!e) return <ErrorBox error={q.error ?? 'Declaratie niet gevonden'} />

  const isOwner = e.employee_id === me.id
  const project = lookup.project(e.project_id)
  const am = lookup.person(e.account_manager_id)
  const canFc = hasRole(me, 'financial_controller') && e.status === 'ingediend'
  const canAm = e.account_manager_id === me.id && ['wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd'].includes(e.status)

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle>
        {TYPE_ICONS[e.expense_type]} {lookup.type(e.expense_type)?.name ?? TYPE_LABELS[e.expense_type]}
      </PageTitle>

      <Card className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-2xl font-bold tabular-nums">{formatEuro(e.amount)}</div>
            <div className="text-sm text-slate-500">{e.description}</div>
          </div>
          <StatusBadge status={e.status} />
        </div>
        {e.status === 'afgekeurd_fc' && e.fc_reason && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            <strong>Reden afkeuring:</strong> {e.fc_reason}
          </div>
        )}
        {e.status === 'am_afgekeurd' && e.am_reason && (
          <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <strong>Accountmanager:</strong> {e.am_reason}
          </div>
        )}

        <dl className="mt-3 divide-y divide-slate-100">
          {!isOwner && <Row label="Medewerker">{lookup.person(e.employee_id)?.full_name}</Row>}
          <Row label="Datum">{formatDate(e.expense_date)}</Row>
          {e.expense_type === 'kilometers' && (
            <>
              <Row label="Van">{e.from_address}</Row>
              <Row label="Naar">{e.to_address}</Row>
              <Row label="Retour">{e.round_trip ? 'Ja' : 'Nee'}</Row>
              <Row label="Kortste route">{e.km_calculated != null ? `${formatKm(e.km_calculated)} enkele reis` : 'Niet berekend'}</Row>
              <Row label="Gedeclareerd">{e.km_declared != null ? formatKm(e.km_declared) : null}</Row>
              {e.km_deviation_reason && <Row label="Reden afwijking">{e.km_deviation_reason}</Row>}
              <Row label="Tarief">{e.km_rate != null ? `${formatEuro(e.km_rate)} / km` : null}</Row>
            </>
          )}
          <Row label={e.expense_type === 'maaltijd' ? 'Restaurant' : 'Leverancier'}>{e.supplier}</Row>
          <Row label="Locatie">{e.location}</Row>
          <Row label="Kenteken">{e.license_plate}</Row>
          <Row label="Project">{project ? `${project.project_number} · ${project.name}` : null}</Row>
          <Row label="Klant">{project?.client}</Row>
          <Row label="Accountmanager">{am?.full_name}</Row>
          {e.recharge != null && <Row label="Doorbelasten">{e.recharge ? 'Ja' : 'Nee'}</Row>}
          <Row label="Loonperiode">{e.payroll_period ? formatPeriod(e.payroll_period) : null}</Row>
          <Row label="Factuur">{e.invoice_reference}</Row>
        </dl>
      </Card>

      <Card className="p-4">
        <div className="mb-2 text-sm font-medium text-slate-700">Bon</div>
        <ReceiptGallery expenseId={e.id} />
      </Card>

      {isOwner && EDITABLE.includes(e.status) && (
        <div className="grid grid-cols-2 gap-2">
          <Link to={`/declaratie/${e.id}/bewerken`}>
            <Button variant="secondary" className="w-full">
              Aanpassen
            </Button>
          </Link>
          <Button busy={submit.isPending} onClick={() => submit.mutate([e.id])}>
            {e.status === 'afgekeurd_fc' ? 'Opnieuw indienen' : 'Indienen'}
          </Button>
        </div>
      )}
      <ErrorBox error={submit.error} />

      {canFc && (
        <Card className="space-y-2 p-4">
          <div className="text-sm font-medium">Beoordeling financial controller</div>
          <FcActions ids={[e.id]} />
        </Card>
      )}
      {canAm && (
        <Card className="space-y-2 p-4">
          <div className="text-sm font-medium">Beoordeling accountmanager</div>
          <AmActions ids={[e.id]} />
        </Card>
      )}

      {(audit.data?.length ?? 0) > 0 && (
        <Card className="p-4">
          <div className="mb-2 text-sm font-medium text-slate-700">Geschiedenis</div>
          <ol className="space-y-2 text-sm">
            {audit.data!.map((a) => (
              <li key={a.id} className="flex justify-between gap-3">
                <span>
                  {ACTIONS[a.action] ?? a.action}
                  {a.actor_id && <span className="text-slate-500"> · {lookup.person(a.actor_id)?.full_name ?? ''}</span>}
                  {a.comment && <span className="block text-xs text-slate-500">{a.comment}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{new Date(a.at).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  )
}
