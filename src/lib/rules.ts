import type { Expense, ExpenseInput, ExpenseStatus, ExpenseType, ExpenseTypeCode, PersonRef, Profile } from './types'

/** Statussen waarin de financial controller akkoord heeft gegeven (telt mee voor de loonadministratie). */
export const FC_APPROVED: ExpenseStatus[] = ['goedgekeurd_fc', 'wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd', 'gefactureerd']
/** Statussen die de accountmanager ziet. */
export const AM_VISIBLE: ExpenseStatus[] = ['wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd', 'gefactureerd']
export const EDITABLE: ExpenseStatus[] = ['concept', 'afgekeurd_fc']

/** Standaard kantooradres (terugval als de instelling ontbreekt). */
export const DEFAULT_OFFICE_ADDRESS = 'De Tienden 22, 5674 TB Nuenen'

export const STATUS_LABELS: Record<ExpenseStatus, string> = {
  concept: 'Concept',
  ingediend: 'Ingediend',
  afgekeurd_fc: 'Afgekeurd',
  goedgekeurd_fc: 'Goedgekeurd',
  wacht_op_am: 'Goedgekeurd · bij accountmanager',
  am_goedgekeurd: 'Goedgekeurd · accountmanager akkoord',
  am_afgekeurd: 'Goedgekeurd · niet doorbelast',
  gefactureerd: 'Gefactureerd aan klant',
}

export const TYPE_LABELS: Record<ExpenseTypeCode, string> = {
  kilometers: 'Kilometers',
  maaltijd: 'Maaltijd',
  intermediair: 'Intermediaire kosten',
  parkeren_prive: 'Parkeren privéauto',
  parkeren_zaak: 'Parkeren auto van de zaak',
}

export const TYPE_ORDER: ExpenseTypeCode[] = ['kilometers', 'maaltijd', 'intermediair', 'parkeren_prive', 'parkeren_zaak']

const euroFormat = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
export const formatEuro = (n: number) => euroFormat.format(n)
export const formatKm = (n: number) => `${n.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} km`
export const formatDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export const formatPeriod = (period: string) => {
  const [y, m] = period.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })
}

export const round2 = (n: number) => Math.round(n * 100) / 100

/** Verwachte kilometers volgens de routedienst (enkele reis × 2 bij retour). */
export function expectedKm(kmCalculated: number | null, roundTrip: boolean): number | null {
  if (kmCalculated == null) return null
  return Math.round(kmCalculated * (roundTrip ? 2 : 1) * 10) / 10
}

export function mileageAmount(kmDeclared: number | null, rate: number): number {
  return round2((kmDeclared ?? 0) * rate)
}

export function deviatesFromRoute(e: Pick<ExpenseInput, 'km_calculated' | 'km_declared' | 'round_trip'>): boolean {
  const expected = expectedKm(e.km_calculated, e.round_trip)
  if (expected == null || e.km_declared == null) return false
  return Math.abs(e.km_declared - expected) > 0.5
}

/**
 * Controle bij indienen. Gelijk aan de controle in de database-functie submit_expense,
 * zodat de medewerker meteen ziet wat er mist.
 */
export function validateForSubmit(
  e: ExpenseInput,
  type: ExpenseType,
  receiptCount: number,
  kmRate: number,
  today = new Date().toISOString().slice(0, 10),
): string[] {
  const errors: string[] = []
  const amount = e.expense_type === 'kilometers' ? mileageAmount(e.km_declared, kmRate) : e.amount

  if (e.expense_type === 'kilometers') {
    if (!e.from_address?.trim() || !e.to_address?.trim()) errors.push('Vul het start- en eindadres in')
    if (!e.km_declared || e.km_declared <= 0) errors.push('Vul het aantal kilometers in')
    if (deviatesFromRoute(e) && !e.km_deviation_reason?.trim())
      errors.push('Geef een reden op waarom je afwijkt van de berekende route')
  } else if (!(e.amount > 0)) {
    errors.push('Vul een bedrag in')
  }
  if (type.receipt_required && receiptCount === 0) errors.push('Voeg een foto van het bonnetje toe')
  if (type.max_amount != null && amount > type.max_amount)
    errors.push(`Het bedrag is hoger dan het maximum van ${formatEuro(type.max_amount)}`)
  if (e.expense_date > today) errors.push('De datum ligt in de toekomst')
  if (!e.description.trim()) errors.push('Vul een omschrijving in')
  if (e.project_id && !e.account_manager_id) errors.push('Kies de accountmanager van het project')
  return errors
}

export function statusAfterFc(approve: boolean, e: Pick<Expense, 'account_manager_id'>): ExpenseStatus {
  if (!approve) return 'afgekeurd_fc'
  return e.account_manager_id ? 'wacht_op_am' : 'goedgekeurd_fc'
}

/** Eerste niet-afgesloten loonperiode vanaf de huidige maand. */
export function openPeriod(closed: string[], now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), 1)
  const key = () => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  while (closed.includes(key())) d.setMonth(d.getMonth() + 1)
  return key()
}

export function shiftPeriod(period: string, months: number): string {
  const [y, m] = period.split('-').map(Number)
  const d = new Date(y, m - 1 + months, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Overzichten
// ---------------------------------------------------------------------------
export interface PayrollRow {
  employee: Pick<Profile, 'id' | 'full_name' | 'employee_number'>
  totals: Record<ExpenseTypeCode, number>
  km: number
  total: number
  count: number
}

export function payrollSummary(
  expenses: Expense[],
  profiles: Pick<Profile, 'id' | 'full_name' | 'employee_number'>[],
): { rows: PayrollRow[]; totals: Record<ExpenseTypeCode, number>; total: number; km: number } {
  const byId = new Map(profiles.map((p) => [p.id, p]))
  const rows = new Map<string, PayrollRow>()
  const emptyTotals = () => Object.fromEntries(TYPE_ORDER.map((t) => [t, 0])) as Record<ExpenseTypeCode, number>
  const totals = emptyTotals()
  let total = 0
  let km = 0

  for (const e of expenses) {
    if (!FC_APPROVED.includes(e.status)) continue
    let row = rows.get(e.employee_id)
    if (!row) {
      const p = byId.get(e.employee_id) ?? { id: e.employee_id, full_name: 'Onbekend', employee_number: null }
      row = { employee: p, totals: emptyTotals(), km: 0, total: 0, count: 0 }
      rows.set(e.employee_id, row)
    }
    row.totals[e.expense_type] = round2(row.totals[e.expense_type] + e.amount)
    row.total = round2(row.total + e.amount)
    row.count++
    totals[e.expense_type] = round2(totals[e.expense_type] + e.amount)
    total = round2(total + e.amount)
    if (e.expense_type === 'kilometers') {
      row.km = round2(row.km + (e.km_declared ?? 0))
      km = round2(km + (e.km_declared ?? 0))
    }
  }

  return {
    rows: [...rows.values()].sort((a, b) => a.employee.full_name.localeCompare(b.employee.full_name, 'nl')),
    totals,
    total,
    km,
  }
}

/** Regels voor een Loket-import: één regel per medewerker per looncomponent. */
export function loketLines(
  summary: ReturnType<typeof payrollSummary>,
  types: ExpenseType[],
  period: string,
): { personeelsnummer: string; naam: string; looncomponent: string; omschrijving: string; bedrag: number; periode: string }[] {
  const lines = []
  for (const row of summary.rows) {
    for (const code of TYPE_ORDER) {
      const amount = row.totals[code]
      if (!amount) continue
      const t = types.find((x) => x.code === code)
      lines.push({
        personeelsnummer: row.employee.employee_number ?? '',
        naam: row.employee.full_name,
        looncomponent: t?.payroll_component ?? '',
        omschrijving: t?.name ?? TYPE_LABELS[code],
        bedrag: amount,
        periode: period,
      })
    }
  }
  return lines
}

export interface ProjectEmployeeGroup {
  employee: PersonRef
  expenses: Expense[]
  total: number
  rechargeTotal: number
}

export function projectOverview(expenses: Expense[], people: PersonRef[]) {
  const byId = new Map(people.map((p) => [p.id, p]))
  const groups = new Map<string, ProjectEmployeeGroup>()
  let total = 0
  let rechargeTotal = 0
  let openToInvoice = 0
  for (const e of expenses) {
    let g = groups.get(e.employee_id)
    if (!g) {
      g = { employee: byId.get(e.employee_id) ?? { id: e.employee_id, full_name: 'Onbekend', email: '' }, expenses: [], total: 0, rechargeTotal: 0 }
      groups.set(e.employee_id, g)
    }
    g.expenses.push(e)
    g.total = round2(g.total + e.amount)
    total = round2(total + e.amount)
    if (e.recharge && (e.status === 'am_goedgekeurd' || e.status === 'gefactureerd')) {
      g.rechargeTotal = round2(g.rechargeTotal + e.amount)
      rechargeTotal = round2(rechargeTotal + e.amount)
      if (e.status === 'am_goedgekeurd') openToInvoice = round2(openToInvoice + e.amount)
    }
  }
  for (const g of groups.values()) g.expenses.sort((a, b) => a.expense_date.localeCompare(b.expense_date))
  return {
    groups: [...groups.values()].sort((a, b) => a.employee.full_name.localeCompare(b.employee.full_name, 'nl')),
    total,
    rechargeTotal,
    openToInvoice,
  }
}

export const hasRole = (p: Pick<Profile, 'roles'> | null | undefined, r: Profile['roles'][number]) =>
  !!p && p.roles.includes(r)
