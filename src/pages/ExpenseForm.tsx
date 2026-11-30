import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { AddressInput } from '../components/AddressInput'
import { OfficeIcon, TypeIcon } from '../components/icons'
import { ProjectPicker } from '../components/ProjectPicker'
import { ReceiptGallery, useReceipts } from '../components/Receipts'
import { Button, Card, ErrorBox, Field, Input, Loading, PageTitle, Select, Sheet, Textarea, cx } from '../components/ui'
import { useAccountManagers, useExpenseMutation, useExpenseTypes, useProjects, useSettings } from '../hooks'
import {
  DEFAULT_OFFICE_ADDRESS,
  EDITABLE,
  TYPE_LABELS,
  TYPE_ORDER,
  deviatesFromRoute,
  expectedKm,
  formatEuro,
  formatKm,
  mileageAmount,
  validateForSubmit,
} from '../lib/rules'
import type { Expense, ExpenseInput, ExpenseTypeCode } from '../lib/types'

const today = () => new Date().toISOString().slice(0, 10)

function emptyInput(type: ExpenseTypeCode): ExpenseInput {
  return {
    expense_type: type,
    expense_date: today(),
    amount: 0,
    description: '',
    project_id: null,
    account_manager_id: null,
    from_address: null,
    to_address: null,
    round_trip: false,
    km_calculated: null,
    km_declared: null,
    km_deviation_reason: null,
    location: null,
    supplier: null,
    license_plate: null,
  }
}

function toInput(e: Expense): ExpenseInput {
  const { id, expense_type, expense_date, amount, description, project_id, account_manager_id, from_address, to_address, round_trip, km_calculated, km_declared, km_deviation_reason, location, supplier, license_plate } = e
  return { id, expense_type, expense_date, amount, description, project_id, account_manager_id, from_address, to_address, round_trip, km_calculated, km_declared, km_deviation_reason, location, supplier, license_plate }
}

export function ChooseType() {
  const types = useExpenseTypes()
  const active = (types.data ?? []).filter((t) => t.active)
  return (
    <div>
      <PageTitle>Wat wil je declareren?</PageTitle>
      {types.isLoading && <Loading />}
      <div className="grid gap-3 sm:grid-cols-2">
        {TYPE_ORDER.filter((c) => active.some((t) => t.code === c)).map((code) => {
          const t = active.find((x) => x.code === code)!
          return (
            <Link key={code} to={`/nieuw/${code}`} className="block">
              <Card className="flex items-center gap-3 p-4 transition-colors hover:border-ink">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-ink text-arctic">
                  <TypeIcon type={code} className="h-6 w-6" />
                </span>
                <div>
                  <div className="font-semibold text-ink">{t.name}</div>
                  <div className="text-xs text-slate-600">{t.receipt_required ? 'Met foto van de bon' : 'Route wordt automatisch berekend'}</div>
                </div>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export function ExpenseForm() {
  const params = useParams()
  const navigate = useNavigate()
  const existing = useQuery({
    queryKey: ['expense', params.id],
    queryFn: () => api.getExpense(params.id!),
    enabled: !!params.id,
  })

  if (params.id && existing.isLoading) return <Loading />
  if (params.id && !existing.data) return <ErrorBox error={existing.error ?? 'Declaratie niet gevonden'} />
  if (existing.data && !EDITABLE.includes(existing.data.status)) {
    navigate(`/declaratie/${existing.data.id}`, { replace: true })
    return null
  }
  const initial = existing.data ? toInput(existing.data) : emptyInput((params.type as ExpenseTypeCode) ?? 'maaltijd')
  return <ExpenseFormInner key={existing.data?.id ?? params.type} initial={initial} existing={existing.data ?? null} />
}

function ExpenseFormInner({ initial, existing }: { initial: ExpenseInput; existing: Expense | null }) {
  const navigate = useNavigate()
  const types = useExpenseTypes()
  const settings = useSettings()
  const projects = useProjects()
  const ams = useAccountManagers()
  const [form, setForm] = useState<ExpenseInput>(initial)
  const [onProject, setOnProject] = useState(!!initial.project_id)
  const [kmTouched, setKmTouched] = useState(initial.km_declared != null && deviatesFromRoute(initial))
  const [routeBusy, setRouteBusy] = useState(false)
  const [routeError, setRouteError] = useState<unknown>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const receipts = useReceipts(form.id)

  const type = types.data?.find((t) => t.code === form.expense_type)
  const rate = settings.data?.km_rate ?? 0.23
  const office = settings.data?.office_address || DEFAULT_OFFICE_ADDRESS
  const isKm = form.expense_type === 'kilometers'
  const set = (patch: Partial<ExpenseInput>) => setForm((f) => ({ ...f, ...patch }))

  async function calculate(from = form.from_address, to = form.to_address) {
    if (!from?.trim() || !to?.trim()) return
    setRouteBusy(true)
    setRouteError(null)
    try {
      const km = await api.routeDistance(from, to)
      setForm((f) => ({ ...f, km_calculated: km, km_declared: expectedKm(km, f.round_trip) }))
      setKmTouched(false)
    } catch (e) {
      setRouteError(e)
      set({ km_calculated: null })
    } finally {
      setRouteBusy(false)
    }
  }

  const save = useExpenseMutation(async (input: ExpenseInput) => api.saveExpense(input))
  const submit = useExpenseMutation(async (id: string) => api.submitExpense(id))
  const remove = useExpenseMutation(async (id: string) => api.deleteExpense(id))

  const payload = (): ExpenseInput => ({
    ...form,
    amount: isKm ? mileageAmount(form.km_declared, rate) : Math.round((form.amount || 0) * 100) / 100,
    project_id: onProject ? form.project_id : null,
    account_manager_id: onProject ? form.account_manager_id : null,
  })

  async function saveDraft(): Promise<Expense> {
    const saved = (await save.mutateAsync([payload()])) as Expense
    if (!form.id) set({ id: saved.id })
    return saved
  }

  async function onSubmit() {
    if (!type) return
    const problems = validateForSubmit(payload(), type, receipts.data?.length ?? 0, rate)
    setErrors(problems)
    if (problems.length) return
    const saved = await saveDraft()
    await submit.mutateAsync([saved.id])
    navigate(`/declaratie/${saved.id}`, { replace: true })
  }

  const amount = isKm ? mileageAmount(form.km_declared, rate) : form.amount
  const deviates = isKm && deviatesFromRoute(form)
  const busy = save.isPending || submit.isPending

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle>
        {type?.name ?? TYPE_LABELS[form.expense_type]}
      </PageTitle>

      {existing?.status === 'afgekeurd_fc' && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <strong>Afgekeurd:</strong> {existing.fc_reason}
          <div className="text-xs">Pas de declaratie aan en dien opnieuw in.</div>
        </div>
      )}

      <Card className="space-y-4 p-4">
        <Field label="Datum">
          <Input type="date" max={today()} value={form.expense_date} onChange={(e) => set({ expense_date: e.target.value })} />
        </Field>

        {isKm ? (
          <>
            <div>
              <Field label="Startadres">
                <AddressInput
                  value={form.from_address ?? ''}
                  placeholder="Straat, plaats"
                  onChange={(v) => set({ from_address: v, km_calculated: null })}
                  onPick={(v) => {
                    set({ from_address: v })
                    calculate(v, form.to_address)
                  }}
                />
              </Field>
              <OfficeButton
                address={office}
                active={form.from_address === office}
                label="Start bij kantoor"
                onClick={() => {
                  set({ from_address: office })
                  calculate(office, form.to_address)
                }}
              />
            </div>
            <div>
              <Field label="Eindadres">
                <AddressInput
                  value={form.to_address ?? ''}
                  placeholder="Straat, plaats"
                  onChange={(v) => set({ to_address: v, km_calculated: null })}
                  onPick={(v) => {
                    set({ to_address: v })
                    calculate(form.from_address, v)
                  }}
                />
              </Field>
              <OfficeButton
                address={office}
                active={form.to_address === office}
                label="Eindig bij kantoor"
                onClick={() => {
                  set({ to_address: office })
                  calculate(form.from_address, office)
                }}
              />
            </div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand-600"
                checked={form.round_trip}
                onChange={(e) => {
                  const round_trip = e.target.checked
                  set(kmTouched ? { round_trip } : { round_trip, km_declared: expectedKm(form.km_calculated, round_trip) ?? form.km_declared })
                }}
              />
              <span className="text-sm">Retour (heen en terug)</span>
            </label>

            <div className="rounded-lg bg-brand-50 p-3 text-sm">
              {routeBusy ? (
                'Kortste route berekenen…'
              ) : form.km_calculated != null ? (
                <>
                  Kortste route: <strong>{formatKm(form.km_calculated)}</strong> enkele reis
                  {form.round_trip && <> · {formatKm(expectedKm(form.km_calculated, true)!)} retour</>}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span>Kies start- en eindadres om de route te berekenen.</span>
                  <Button variant="ghost" type="button" onClick={() => calculate()} disabled={!form.from_address || !form.to_address}>
                    Bereken
                  </Button>
                </div>
              )}
              <ErrorBox error={routeError} />
            </div>

            <Field label="Gedeclareerde kilometers" hint="Wordt ingevuld op basis van de kortste route. Pas alleen aan als je echt anders hebt gereden.">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.1"
                value={form.km_declared ?? ''}
                onChange={(e) => {
                  setKmTouched(true)
                  set({ km_declared: e.target.value === '' ? null : Number(e.target.value) })
                }}
              />
            </Field>
            {deviates && (
              <Field label="Reden afwijking van de route">
                <Input
                  value={form.km_deviation_reason ?? ''}
                  placeholder="Bijv. omleiding, extra stop bij klant"
                  onChange={(e) => set({ km_deviation_reason: e.target.value })}
                />
              </Field>
            )}
          </>
        ) : (
          <Field label="Bedrag (incl. btw)" hint={type?.max_amount != null ? `Maximaal ${formatEuro(type.max_amount)}` : undefined}>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">€</span>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                className="pl-7"
                value={form.amount || ''}
                onChange={(e) => set({ amount: Number(e.target.value) })}
              />
            </div>
          </Field>
        )}

        <Field label="Omschrijving">
          <Textarea
            value={form.description}
            placeholder={isKm ? 'Doel van de rit, bijv. klantbezoek' : 'Waarvoor zijn de kosten gemaakt?'}
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>

        {(form.expense_type === 'maaltijd' || form.expense_type === 'intermediair') && (
          <Field label={form.expense_type === 'maaltijd' ? 'Restaurant / plaats (optioneel)' : 'Leverancier (optioneel)'}>
            <Input value={form.supplier ?? ''} onChange={(e) => set({ supplier: e.target.value || null })} />
          </Field>
        )}
        {(form.expense_type === 'parkeren_prive' || form.expense_type === 'parkeren_zaak') && (
          <Field label="Locatie (optioneel)">
            <Input value={form.location ?? ''} placeholder="Bijv. Q-Park Centrum" onChange={(e) => set({ location: e.target.value || null })} />
          </Field>
        )}
        {form.expense_type === 'parkeren_zaak' && (
          <Field label="Kenteken (optioneel)">
            <Input
              value={form.license_plate ?? ''}
              placeholder="XX-123-X"
              autoCapitalize="characters"
              onChange={(e) => set({ license_plate: e.target.value.toUpperCase() || null })}
            />
          </Field>
        )}

        <div className="border-t border-slate-100 pt-4">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand-600"
              checked={onProject}
              onChange={(e) => setOnProject(e.target.checked)}
            />
            <span className="text-sm font-medium">Kosten gemaakt voor een project</span>
          </label>
          {onProject && (
            <div className="mt-3 space-y-3">
              <Field label="Project">
                <ProjectPicker
                  projects={projects.data ?? []}
                  value={form.project_id}
                  onChange={(p) => set({ project_id: p?.id ?? null, account_manager_id: p?.account_manager_id ?? form.account_manager_id })}
                />
              </Field>
              <Field label="Accountmanager" hint="Wordt automatisch gekozen bij het project; je kunt een andere kiezen.">
                <Select value={form.account_manager_id ?? ''} onChange={(e) => set({ account_manager_id: e.target.value || null })}>
                  <option value="">Kies accountmanager…</option>
                  {(ams.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
        </div>

        {type && (type.receipt_required || form.expense_type !== 'kilometers') && (
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 text-sm font-medium text-slate-700">
              Bon {type.receipt_required ? <span className="text-red-600">*</span> : '(optioneel)'}
            </div>
            <ReceiptGallery
              expenseId={form.id}
              canAdd
              canDelete={!existing || existing.status === 'concept'}
              onBeforeAdd={async () => (await saveDraft()).id}
            />
          </div>
        )}
      </Card>

      <Card className="mt-4 flex items-center justify-between p-4">
        <span className="text-sm text-slate-600">Te ontvangen</span>
        <span className="font-tektur text-xl font-semibold tabular-nums">{formatEuro(amount || 0)}</span>
      </Card>
      {isKm && <p className="mt-1 px-1 text-xs text-slate-500">Tarief {formatEuro(rate)} per km</p>}

      {errors.length > 0 && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <ul className="list-disc pl-4">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-2">
        <ErrorBox error={save.error ?? submit.error ?? remove.error} />
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
        <Button className="sm:flex-1" busy={submit.isPending} disabled={busy || !type || !settings.data} onClick={onSubmit}>
          Indienen
        </Button>
        <Button
          variant="secondary"
          className="sm:flex-1"
          busy={save.isPending && !submit.isPending}
          disabled={busy || !settings.data}
          onClick={async () => {
            await saveDraft()
            navigate('/')
          }}
        >
          Opslaan als concept
        </Button>
        {existing?.status === 'concept' && (
          <Button
            variant="ghost"
            className="text-red-600"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            Verwijderen
          </Button>
        )}
        {existing && (
          <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Concept verwijderen">
            <div className="space-y-3">
              <p className="text-sm text-slate-600">De declaratie en de bijbehorende bonnen worden verwijderd.</p>
              <Button
                variant="danger"
                className="w-full"
                busy={remove.isPending}
                onClick={async () => {
                  await remove.mutateAsync([existing.id])
                  navigate('/')
                }}
              >
                Verwijderen
              </Button>
            </div>
          </Sheet>
        )}
      </div>
    </div>
  )
}

/** Vult met één tik het kantooradres in als start- of eindadres. */
function OfficeButton({ address, active, label, onClick }: { address: string; active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={address}
      className={cx(
        'mt-2 inline-flex min-h-11 max-w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        active ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white text-ink hover:border-ink',
      )}
    >
      <OfficeIcon className={cx('h-5 w-5 shrink-0', active ? 'text-arctic' : 'text-brand-600')} />
      <span className="min-w-0">
        {label}
        <span className={cx('block truncate text-xs font-normal', active ? 'text-white/75' : 'text-slate-600')}>{address}</span>
      </span>
    </button>
  )
}
