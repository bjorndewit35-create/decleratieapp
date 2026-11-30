import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api'
import { Button, Card, ErrorBox, Field, Input, Loading, PageTitle, Pill, Sheet, cx } from '../components/ui'
import { useAccountManagers, useExpenseTypes, useProfiles, useProjects, useSettings } from '../hooks'
import { readSheet } from '../lib/exports'
import { parseProjectRows, type ImportedProject } from '../lib/projectImport'
import type { ExpenseType, Profile, Role, Settings } from '../lib/types'

const ROLE_LABELS: Record<Role, string> = {
  medewerker: 'Medewerker',
  accountmanager: 'Accountmanager',
  financial_controller: 'Financial controller',
}
const ROLES: Role[] = ['medewerker', 'accountmanager', 'financial_controller']

export function Admin() {
  const [tab, setTab] = useState<'gebruikers' | 'projecten' | 'instellingen'>('gebruikers')
  return (
    <div>
      <PageTitle>Beheer</PageTitle>
      <div className="mb-4 flex gap-1 rounded-lg bg-slate-200/60 p-1">
        {(['gebruikers', 'projecten', 'instellingen'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx('flex-auto rounded-md px-1.5 py-2 text-sm font-medium whitespace-nowrap capitalize sm:px-3', tab === t ? 'bg-white shadow-sm' : 'text-slate-600')}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'gebruikers' && <Users />}
      {tab === 'projecten' && <Projects />}
      {tab === 'instellingen' && <SettingsTab />}
    </div>
  )
}

function RolePicker({ value, onChange }: { value: Role[]; onChange: (r: Role[]) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {ROLES.map((r) => (
        <label key={r} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-brand-600"
            checked={value.includes(r)}
            onChange={(e) => onChange(e.target.checked ? [...value, r] : value.filter((x) => x !== r))}
          />
          {ROLE_LABELS[r]}
        </label>
      ))}
    </div>
  )
}

function Users() {
  const profiles = useProfiles()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Profile | null>(null)
  const [inviting, setInviting] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', employee_number: '', roles: ['medewerker'] as Role[] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['profiles'] })
      await qc.invalidateQueries({ queryKey: ['account-managers'] })
    } catch (e) {
      setError(e)
      throw e
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setInviting(true)}>Medewerker uitnodigen</Button>
      </div>
      {profiles.isLoading ? (
        <Loading />
      ) : (
        <Card className="divide-y divide-slate-100">
          {(profiles.data ?? []).map((p) => (
            <button key={p.id} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setEditing(p)}>
              <div className="min-w-0">
                <div className={cx('font-medium', !p.active && 'text-slate-400 line-through')}>{p.full_name || p.email}</div>
                <div className="truncate text-xs text-slate-500">
                  {p.email} · {p.employee_number ? `pers.nr ${p.employee_number}` : 'geen personeelsnummer'}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-1">
                {p.roles.includes('financial_controller') && <Pill tone="blue">FC</Pill>}
                {p.roles.includes('accountmanager') && <Pill tone="green">AM</Pill>}
              </div>
            </button>
          ))}
        </Card>
      )}

      <Sheet open={inviting} onClose={() => setInviting(false)} title="Medewerker uitnodigen">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            await run(() => api.inviteUser({ ...form, employee_number: form.employee_number || null }))
            setInviting(false)
            setForm({ full_name: '', email: '', employee_number: '', roles: ['medewerker'] })
          }}
        >
          <Field label="Naam">
            <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </Field>
          <Field label="E-mailadres">
            <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Personeelsnummer (Loket)">
            <Input value={form.employee_number} onChange={(e) => setForm({ ...form, employee_number: e.target.value })} />
          </Field>
          <RolePicker value={form.roles} onChange={(roles) => setForm({ ...form, roles })} />
          <ErrorBox error={error} />
          <Button type="submit" className="w-full" busy={busy}>
            Uitnodiging versturen
          </Button>
          {api.mode === 'demo' && <p className="text-xs text-slate-500">In de demo wordt geen e-mail verstuurd.</p>}
        </form>
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Medewerker">
        {editing && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              await run(() =>
                api.updateProfile(editing.id, {
                  full_name: editing.full_name,
                  employee_number: editing.employee_number || null,
                  roles: editing.roles,
                  active: editing.active,
                }),
              )
              setEditing(null)
            }}
          >
            <div className="text-sm text-slate-500">{editing.email}</div>
            <Field label="Naam">
              <Input value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} />
            </Field>
            <Field label="Personeelsnummer (Loket)">
              <Input value={editing.employee_number ?? ''} onChange={(e) => setEditing({ ...editing, employee_number: e.target.value })} />
            </Field>
            <RolePicker value={editing.roles} onChange={(roles) => setEditing({ ...editing, roles })} />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand-600"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
              />
              Actief (uit = geen toegang meer)
            </label>
            <ErrorBox error={error} />
            <Button type="submit" className="w-full" busy={busy}>
              Opslaan
            </Button>
          </form>
        )}
      </Sheet>
    </div>
  )
}

function Projects() {
  const projects = useProjects()
  const ams = useAccountManagers()
  const qc = useQueryClient()
  const [preview, setPreview] = useState<ImportedProject[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setMessage(null)
    try {
      setPreview(parseProjectRows(await readSheet(file), ams.data ?? []))
    } catch (e) {
      setError(e)
    }
  }

  const valid = (preview ?? []).filter((r) => !r.error)
  const amName = (id: string | null) => ams.data?.find((a) => a.id === id)?.full_name ?? '—'
  const list = (projects.data ?? []).filter((p) =>
    `${p.project_number} ${p.name} ${p.client}`.toLowerCase().includes(filter.toLowerCase()),
  )

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <div className="font-semibold">Projecten importeren</div>
        <p className="text-sm text-slate-600">
          Upload een Excel- of CSV-bestand met de kolommen <strong>Projectnummer</strong>, <strong>Projectnaam</strong>,{' '}
          <strong>Klant</strong> en <strong>Accountmanager</strong> (e-mailadres of naam). Bestaande projectnummers worden bijgewerkt.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            onFile(e.target.files?.[0])
            e.target.value = ''
          }}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:font-semibold file:text-brand-700"
        />
        <ErrorBox error={error} />
        {message && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>}
        {preview && (
          <div className="space-y-3">
            <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Nummer</th>
                    <th className="px-2 py-1.5">Naam</th>
                    <th className="px-2 py-1.5">Klant</th>
                    <th className="px-2 py-1.5">Accountmanager</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.map((r, i) => (
                    <tr key={i} className={r.error ? 'bg-red-50' : ''}>
                      <td className="px-2 py-1.5">{r.project_number}</td>
                      <td className="px-2 py-1.5">{r.name}</td>
                      <td className="px-2 py-1.5">{r.client}</td>
                      <td className="px-2 py-1.5">
                        {r.error ? <span className="text-red-700">{r.error}</span> : r.account_manager_id ? amName(r.account_manager_id) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setPreview(null)}>
                Annuleren
              </Button>
              <Button
                className="flex-1"
                busy={busy}
                disabled={!valid.length}
                onClick={async () => {
                  setBusy(true)
                  setError(null)
                  try {
                    const n = await api.upsertProjects(
                      valid.map(({ project_number, name, client, account_manager_id }) => ({ project_number, name, client, account_manager_id })),
                    )
                    await qc.invalidateQueries({ queryKey: ['projects'] })
                    setMessage(`${n} project(en) geïmporteerd${preview.length > valid.length ? `, ${preview.length - valid.length} overgeslagen` : ''}.`)
                    setPreview(null)
                  } catch (e) {
                    setError(e)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {valid.length} project(en) importeren
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="border-b border-slate-100 p-3">
          <Input placeholder="Zoeken…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        {projects.isLoading ? (
          <Loading />
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className={cx('min-w-0', !p.active && 'opacity-50')}>
                  <div className="text-sm font-medium">
                    {p.project_number} · {p.name}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {p.client} · {amName(p.account_manager_id)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="shrink-0 text-xs"
                  onClick={async () => {
                    await api.setProjectActive(p.id, !p.active)
                    await qc.invalidateQueries({ queryKey: ['projects'] })
                  }}
                >
                  {p.active ? 'Archiveren' : 'Activeren'}
                </Button>
              </div>
            ))}
            {list.length === 0 && <div className="px-4 py-6 text-center text-sm text-slate-500">Geen projecten</div>}
          </div>
        )}
      </Card>
    </div>
  )
}

function SettingsTab() {
  const settings = useSettings()
  const types = useExpenseTypes()
  const qc = useQueryClient()
  const [rate, setRate] = useState<string | null>(null)
  const [office, setOffice] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, Partial<ExpenseType>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)

  if (settings.isLoading || types.isLoading) return <Loading />
  const value = <K extends keyof ExpenseType>(t: ExpenseType, k: K): ExpenseType[K] => (edits[t.code]?.[k] ?? t[k]) as ExpenseType[K]
  const edit = (code: string, patch: Partial<ExpenseType>) => {
    setSaved(false)
    setEdits((e) => ({ ...e, [code]: { ...e[code], ...patch } }))
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <Field label="Kilometervergoeding per km" hint="Fiscaal onbelast maximum 2026: € 0,23. Het tarief wordt vastgelegd op het moment van indienen.">
          <div className="relative max-w-40">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">€</span>
            <Input
              type="number"
              step="0.01"
              min={0}
              className="pl-7"
              value={rate ?? String(settings.data?.km_rate ?? '')}
              onChange={(e) => {
                setSaved(false)
                setRate(e.target.value)
              }}
            />
          </div>
        </Field>
        <Field label="Kantooradres" hint="Medewerkers vullen dit met één tik in als start- of eindadres bij kilometers.">
          <Input
            id="office-address"
            value={office ?? settings.data?.office_address ?? ''}
            onChange={(e) => {
              setSaved(false)
              setOffice(e.target.value)
            }}
          />
        </Field>
      </Card>

      <Card className="divide-y divide-slate-100">
        <div className="px-4 py-3 font-semibold">Declaratiesoorten</div>
        {(types.data ?? []).map((t) => (
          <div key={t.code} className="space-y-3 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <Input className="max-w-xs font-medium" value={value(t, 'name')} onChange={(e) => edit(t.code, { name: e.target.value })} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={value(t, 'active')} onChange={(e) => edit(t.code, { active: e.target.checked })} />
                Actief
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Looncomponent Loket">
                <Input value={value(t, 'payroll_component')} placeholder="bijv. 7310" onChange={(e) => edit(t.code, { payroll_component: e.target.value })} />
              </Field>
              {t.code !== 'kilometers' && (
                <Field label="Maximumbedrag (optioneel)">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={value(t, 'max_amount') ?? ''}
                    onChange={(e) => edit(t.code, { max_amount: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </Field>
              )}
              <label className="flex items-center gap-2 self-end pb-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-brand-600"
                  checked={value(t, 'receipt_required')}
                  onChange={(e) => edit(t.code, { receipt_required: e.target.checked })}
                />
                Bon verplicht
              </label>
            </div>
          </div>
        ))}
      </Card>

      <ErrorBox error={error} />
      <Button
        className="w-full"
        busy={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            const patch: Partial<Settings> = {}
            if (rate != null) patch.km_rate = Number(rate)
            if (office != null && office.trim()) patch.office_address = office.trim()
            if (Object.keys(patch).length) await api.updateSettings(patch)
            for (const [code, patch] of Object.entries(edits)) await api.updateExpenseType(code, patch)
            await qc.invalidateQueries({ queryKey: ['settings'] })
            await qc.invalidateQueries({ queryKey: ['types'] })
            setEdits({})
            setRate(null)
            setOffice(null)
            setSaved(true)
          } catch (e) {
            setError(e)
          } finally {
            setBusy(false)
          }
        }}
      >
        {saved ? 'Opgeslagen ✓' : 'Instellingen opslaan'}
      </Button>
    </div>
  )
}
