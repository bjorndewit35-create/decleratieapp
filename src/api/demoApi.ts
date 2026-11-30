// Demo-modus: alle gegevens staan in de browser (localStorage, anders in het geheugen).
// Bedoeld om de app uit te proberen zonder Supabase. Volgt dezelfde regels als de database.
import type { Api } from './types'
import type {
  AuditEntry,
  Expense,
  ExpenseInput,
  ExpenseType,
  PayrollPeriod,
  Profile,
  Project,
  Receipt,
  Settings,
} from '../lib/types'
import { AM_VISIBLE, DEFAULT_OFFICE_ADDRESS, EDITABLE, mileageAmount, openPeriod, statusAfterFc, validateForSubmit } from '../lib/rules'

interface Db {
  version: number
  profiles: Profile[]
  projects: Project[]
  types: ExpenseType[]
  settings: Settings
  periods: PayrollPeriod[]
  expenses: Expense[]
  receipts: (Receipt & { data_url: string })[]
  audit: AuditEntry[]
}

const KEY = 'declaratie-demo-db'
const USER_KEY = 'declaratie-demo-user'
const VERSION = 1

/**
 * Browseropslag met terugval naar het geheugen: in een privévenster of een voorbeeldweergave
 * kan localStorage ontbreken of fouten geven. De demo werkt dan gewoon, alleen zonder bewaren.
 */
const memory = new Map<string, string>()
const store = {
  get(key: string): string | null {
    if (memory.has(key)) return memory.get(key)!
    try {
      const v = localStorage.getItem(key)
      if (v != null) memory.set(key, v)
      return v
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    memory.set(key, value)
    try {
      localStorage.setItem(key, value)
    } catch {
      /* alleen in het geheugen */
    }
  },
  remove(key: string) {
    memory.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {
      /* niets te doen */
    }
  },
}

const ids = {
  fc: 'demo-fc',
  am1: 'demo-am-1',
  am2: 'demo-am-2',
  e1: 'demo-emp-1',
  e2: 'demo-emp-2',
}

export const DEMO_USERS = [
  { id: ids.e1, label: 'Emma de Boer', role: 'Medewerker' },
  { id: ids.am1, label: 'Arie Jansen', role: 'Accountmanager' },
  { id: ids.fc, label: 'Fien Visser', role: 'Financial controller' },
]

const CITIES: [string, number, number][] = [
  [DEFAULT_OFFICE_ADDRESS, 51.4652, 5.5637],
  ['Stationsplein 1, Amsterdam', 52.3789, 4.9003],
  ['Dam 1, Amsterdam', 52.3731, 4.8932],
  ['Zuidas, Gustav Mahlerlaan 10, Amsterdam', 52.3383, 4.8722],
  ['Jaarbeursplein 6, Utrecht', 52.0894, 5.1103],
  ['Neude 11, Utrecht', 52.0927, 5.1203],
  ['Coolsingel 40, Rotterdam', 51.9225, 4.4792],
  ['Wilhelminakade 1, Rotterdam', 51.9066, 4.4882],
  ['Spui 70, Den Haag', 52.0776, 4.3171],
  ['Stationsplein 9, Eindhoven', 51.4431, 5.4797],
  ['Grote Markt 1, Groningen', 53.2192, 6.5681],
  ['Stationsplein 10, Zwolle', 52.5048, 6.0915],
  ['Stationsplein 1, Arnhem', 51.9845, 5.8987],
  ['Vrijthof 1, Maastricht', 50.8489, 5.6883],
  ['Grote Markt 1, Breda', 51.5889, 4.7759],
  ['Stationsplein 1, Amersfoort', 52.1531, 5.3731],
  ['Plein 1944 1, Nijmegen', 51.8443, 5.8608],
  ['Stationsplein 1, Leiden', 52.1664, 4.4815],
  ['Grote Markt 2, Haarlem', 52.3812, 4.6366],
  ['Stationsplein 1, Apeldoorn', 52.2113, 5.9636],
  ['Markt 1, ’s-Hertogenbosch', 51.6884, 5.3042],
]

function receiptSvg(title: string, amount: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420"><rect width="300" height="420" fill="#fffdf7"/><text x="150" y="50" font-family="monospace" font-size="20" text-anchor="middle">${title}</text><line x1="20" y1="80" x2="280" y2="80" stroke="#999" stroke-dasharray="4"/><text x="30" y="130" font-family="monospace" font-size="16">Omschrijving</text><text x="30" y="300" font-family="monospace" font-size="18">TOTAAL</text><text x="270" y="300" font-family="monospace" font-size="18" text-anchor="end">${amount}</text><text x="150" y="380" font-family="monospace" font-size="12" text-anchor="middle">Voorbeeldbon (demo)</text></svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86400000))
const nowIso = () => new Date().toISOString()

function seed(): Db {
  const profiles: Profile[] = [
    { id: ids.fc, full_name: 'Fien Visser', email: 'fien@voorbeeld.nl', employee_number: '1001', roles: ['medewerker', 'financial_controller'], active: true },
    { id: ids.am1, full_name: 'Arie Jansen', email: 'arie@voorbeeld.nl', employee_number: '1002', roles: ['medewerker', 'accountmanager'], active: true },
    { id: ids.am2, full_name: 'Sanne Bakker', email: 'sanne@voorbeeld.nl', employee_number: '1003', roles: ['medewerker', 'accountmanager'], active: true },
    { id: ids.e1, full_name: 'Emma de Boer', email: 'emma@voorbeeld.nl', employee_number: '1004', roles: ['medewerker'], active: true },
    { id: ids.e2, full_name: 'Bas Mulder', email: 'bas@voorbeeld.nl', employee_number: '1005', roles: ['medewerker'], active: true },
  ]
  const projects: Project[] = [
    { id: 'demo-p1', project_number: 'P-2026-014', name: 'ERP-implementatie', client: 'Van Dijk Logistiek BV', account_manager_id: ids.am1, active: true },
    { id: 'demo-p2', project_number: 'P-2026-021', name: 'Interim controlling', client: 'Zorggroep Midden', account_manager_id: ids.am1, active: true },
    { id: 'demo-p3', project_number: 'P-2026-033', name: 'Due diligence', client: 'Noordzee Holding', account_manager_id: ids.am2, active: true },
  ]
  const types: ExpenseType[] = [
    { code: 'kilometers', name: 'Kilometervergoeding', receipt_required: false, payroll_component: '', max_amount: null, sort_order: 1, active: true },
    { code: 'maaltijd', name: 'Maaltijdvergoeding', receipt_required: true, payroll_component: '', max_amount: null, sort_order: 2, active: true },
    { code: 'intermediair', name: 'Intermediaire kosten', receipt_required: true, payroll_component: '', max_amount: null, sort_order: 3, active: true },
    { code: 'parkeren_prive', name: 'Parkeerkosten privéauto', receipt_required: true, payroll_component: '', max_amount: null, sort_order: 4, active: true },
    { code: 'parkeren_zaak', name: 'Parkeerkosten auto van de zaak', receipt_required: true, payroll_component: '', max_amount: null, sort_order: 5, active: true },
  ]
  const period = openPeriod([])
  const blank: Omit<Expense, 'id' | 'employee_id' | 'expense_type' | 'amount' | 'description' | 'status'> = {
    expense_date: daysAgo(3),
    project_id: null,
    account_manager_id: null,
    from_address: null,
    to_address: null,
    round_trip: false,
    km_calculated: null,
    km_declared: null,
    km_deviation_reason: null,
    km_rate: null,
    location: null,
    supplier: null,
    license_plate: null,
    submitted_at: null,
    fc_reviewed_by: null,
    fc_reviewed_at: null,
    fc_reason: null,
    am_reviewed_by: null,
    am_reviewed_at: null,
    am_reason: null,
    recharge: null,
    payroll_period: null,
    invoiced_at: null,
    invoice_reference: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  }
  const expenses: Expense[] = [
    { ...blank, id: 'demo-x1', employee_id: ids.e1, expense_type: 'kilometers', amount: mileageAmount(91.2, 0.23), km_rate: 0.23, description: 'Workshop bij klant', from_address: 'Jaarbeursplein 6, Utrecht', to_address: 'Coolsingel 40, Rotterdam', round_trip: true, km_calculated: 45.6, km_declared: 91.2, project_id: 'demo-p1', account_manager_id: ids.am1, status: 'ingediend', submitted_at: nowIso(), expense_date: daysAgo(4) },
    { ...blank, id: 'demo-x2', employee_id: ids.e1, expense_type: 'maaltijd', amount: 16.8, description: 'Lunch tijdens workshop', location: 'Rotterdam', project_id: 'demo-p1', account_manager_id: ids.am1, status: 'ingediend', submitted_at: nowIso(), expense_date: daysAgo(4) },
    { ...blank, id: 'demo-x3', employee_id: ids.e2, expense_type: 'parkeren_zaak', amount: 12.5, description: 'Parkeren bij klant', location: 'Q-Park Zuidas', license_plate: 'XK-123-B', project_id: 'demo-p2', account_manager_id: ids.am1, status: 'wacht_op_am', submitted_at: nowIso(), fc_reviewed_by: ids.fc, fc_reviewed_at: nowIso(), payroll_period: period, expense_date: daysAgo(8) },
    { ...blank, id: 'demo-x4', employee_id: ids.e2, expense_type: 'intermediair', amount: 34.95, description: 'Vakliteratuur', supplier: 'Managementboek', status: 'goedgekeurd_fc', submitted_at: nowIso(), fc_reviewed_by: ids.fc, fc_reviewed_at: nowIso(), payroll_period: period, expense_date: daysAgo(10) },
    { ...blank, id: 'demo-x5', employee_id: ids.e1, expense_type: 'parkeren_prive', amount: 7.2, description: 'Parkeren kantoor Amsterdam', location: 'Amsterdam Centrum', status: 'afgekeurd_fc', fc_reason: 'Bon is onleesbaar, graag opnieuw fotograferen', submitted_at: nowIso(), fc_reviewed_by: ids.fc, fc_reviewed_at: nowIso(), expense_date: daysAgo(12) },
    { ...blank, id: 'demo-x6', employee_id: ids.am1, expense_type: 'kilometers', amount: mileageAmount(190.4, 0.23), km_rate: 0.23, description: 'Kick-off', from_address: DEFAULT_OFFICE_ADDRESS, to_address: 'Neude 11, Utrecht', round_trip: true, km_calculated: 95.2, km_declared: 190.4, project_id: 'demo-p2', account_manager_id: ids.am1, status: 'am_goedgekeurd', recharge: true, submitted_at: nowIso(), fc_reviewed_by: ids.fc, fc_reviewed_at: nowIso(), am_reviewed_by: ids.am1, am_reviewed_at: nowIso(), payroll_period: period, expense_date: daysAgo(14) },
  ]
  const receipts = [
    { id: 'demo-r1', expense_id: 'demo-x2', storage_path: 'demo/x2.svg', content_type: 'image/svg+xml', uploaded_at: nowIso(), data_url: receiptSvg('Brasserie Coolsingel', '€ 16,80') },
    { id: 'demo-r2', expense_id: 'demo-x3', storage_path: 'demo/x3.svg', content_type: 'image/svg+xml', uploaded_at: nowIso(), data_url: receiptSvg('Q-Park Zuidas', '€ 12,50') },
    { id: 'demo-r3', expense_id: 'demo-x4', storage_path: 'demo/x4.svg', content_type: 'image/svg+xml', uploaded_at: nowIso(), data_url: receiptSvg('Managementboek', '€ 34,95') },
    { id: 'demo-r4', expense_id: 'demo-x5', storage_path: 'demo/x5.svg', content_type: 'image/svg+xml', uploaded_at: nowIso(), data_url: receiptSvg('Parkeren', '€ 7,20') },
  ]
  return { version: VERSION, profiles, projects, types, settings: { km_rate: 0.23, office_address: DEFAULT_OFFICE_ADDRESS }, periods: [], expenses, receipts, audit: [] }
}

function load(): Db {
  try {
    const raw = store.get(KEY)
    if (raw) {
      const db = JSON.parse(raw) as Db
      if (db.version === VERSION) return db
    }
  } catch {
    /* opnieuw beginnen */
  }
  const db = seed()
  save(db)
  return db
}

function save(db: Db) {
  store.set(KEY, JSON.stringify(db))
}

const delay = () => new Promise((r) => setTimeout(r, 120))

function haversine(a: [number, number], b: [number, number]) {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[0] - a[0])
  const dLon = toRad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function resetDemo() {
  store.remove(KEY)
  store.remove(USER_KEY)
}

export function setDemoUser(id: string | null) {
  if (id) store.set(USER_KEY, id)
  else store.remove(USER_KEY)
}

export function createDemoApi(): Api {
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())

  const me = () => {
    const id = store.get(USER_KEY)
    const db = load()
    const p = db.profiles.find((x) => x.id === id && x.active)
    if (!p) throw new Error('Niet ingelogd')
    return p
  }
  const isFc = (p: Profile) => p.roles.includes('financial_controller')
  const log = (db: Db, expense_id: string, action: string, comment: string | null = null) => {
    db.audit.push({ id: db.audit.length + 1, expense_id, action, actor_id: me().id, at: nowIso(), comment })
  }
  const canSee = (p: Profile, e: Expense) =>
    e.employee_id === p.id || isFc(p) || (e.account_manager_id === p.id && AM_VISIBLE.includes(e.status))

  async function mutate<T>(fn: (db: Db) => T): Promise<T> {
    await delay()
    const db = load()
    const result = fn(db)
    save(db)
    return result
  }
  async function read<T>(fn: (db: Db) => T): Promise<T> {
    await delay()
    return structuredClone(fn(load()))
  }

  return {
    mode: 'demo',

    async currentProfile() {
      try {
        return me()
      } catch {
        return null
      }
    },
    onAuthChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    async signInWithPassword(email) {
      const p = load().profiles.find((x) => x.email.toLowerCase() === email.toLowerCase())
      if (!p) throw new Error('Onbekend e-mailadres in de demo')
      setDemoUser(p.id)
      notify()
    },
    async signInWithMagicLink() {
      throw new Error('Inloglinks werken alleen met Supabase. Kies in de demo een gebruiker.')
    },
    async resetPassword() {
      throw new Error('Niet beschikbaar in de demo')
    },
    async updatePassword() {},
    async signOut() {
      setDemoUser(null)
      notify()
    },

    listProfiles: () =>
      read((db) => {
        const p = me()
        if (isFc(p)) return db.profiles
        const visible = new Set([p.id, ...db.expenses.filter((e) => canSee(p, e)).map((e) => e.employee_id)])
        return db.profiles.filter((x) => visible.has(x.id))
      }),
    listAccountManagers: () =>
      read((db) =>
        db.profiles
          .filter((p) => p.active && p.roles.includes('accountmanager'))
          .map(({ id, full_name, email }) => ({ id, full_name, email })),
      ),
    updateProfile: (id, patch) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Geen toegang')
        Object.assign(db.profiles.find((p) => p.id === id)!, patch)
      }),
    inviteUser: (input) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Geen toegang')
        if (db.profiles.some((p) => p.email.toLowerCase() === input.email.toLowerCase()))
          throw new Error('Dit e-mailadres bestaat al')
        db.profiles.push({ id: crypto.randomUUID(), active: true, ...input })
      }),

    listProjects: () => read((db) => [...db.projects].sort((a, b) => a.project_number.localeCompare(b.project_number))),
    upsertProjects: (rows) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Geen toegang')
        for (const r of rows) {
          const existing = db.projects.find((p) => p.project_number === r.project_number)
          if (existing) Object.assign(existing, r, { active: true })
          else db.projects.push({ id: crypto.randomUUID(), active: true, ...r })
        }
        return rows.length
      }),
    setProjectActive: (id, active) =>
      mutate((db) => {
        db.projects.find((p) => p.id === id)!.active = active
      }),
    listExpenseTypes: () => read((db) => db.types),
    updateExpenseType: (code, patch) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Geen toegang')
        Object.assign(db.types.find((t) => t.code === code)!, patch)
      }),
    // Oudere demo-opslag kent nog geen kantooradres
    getSettings: () => read((db) => ({ ...db.settings, office_address: db.settings.office_address || DEFAULT_OFFICE_ADDRESS })),
    updateSettings: (patch) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Geen toegang')
        Object.assign(db.settings, patch)
      }),

    listMyExpenses: () =>
      read((db) =>
        db.expenses.filter((e) => e.employee_id === me().id).sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
      ),
    getExpense: (id) => read((db) => db.expenses.find((e) => e.id === id && canSee(me(), e)) ?? null),
    saveExpense: (input: ExpenseInput) =>
      mutate((db) => {
        const p = me()
        const amount = input.expense_type === 'kilometers' ? mileageAmount(input.km_declared, db.settings.km_rate) : input.amount
        const km_rate = input.expense_type === 'kilometers' ? db.settings.km_rate : null
        if (input.id) {
          const e = db.expenses.find((x) => x.id === input.id)
          if (!e || e.employee_id !== p.id || !EDITABLE.includes(e.status)) throw new Error('Deze declaratie kan niet meer worden aangepast')
          Object.assign(e, input, { amount, km_rate, updated_at: nowIso() })
          return structuredClone(e)
        }
        const e: Expense = {
          ...input,
          id: crypto.randomUUID(),
          employee_id: p.id,
          amount,
          km_rate,
          status: 'concept',
          submitted_at: null,
          fc_reviewed_by: null,
          fc_reviewed_at: null,
          fc_reason: null,
          am_reviewed_by: null,
          am_reviewed_at: null,
          am_reason: null,
          recharge: null,
          payroll_period: null,
          invoiced_at: null,
          invoice_reference: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        }
        db.expenses.push(e)
        log(db, e.id, 'aangemaakt')
        return structuredClone(e)
      }),
    deleteExpense: (id) =>
      mutate((db) => {
        const e = db.expenses.find((x) => x.id === id)
        if (!e || e.employee_id !== me().id || e.status !== 'concept') throw new Error('Alleen concepten kunnen worden verwijderd')
        db.expenses = db.expenses.filter((x) => x.id !== id)
        db.receipts = db.receipts.filter((r) => r.expense_id !== id)
      }),
    submitExpense: (id) =>
      mutate((db) => {
        const e = db.expenses.find((x) => x.id === id)
        if (!e || e.employee_id !== me().id) throw new Error('Declaratie niet gevonden')
        if (!EDITABLE.includes(e.status)) throw new Error('Deze declaratie is al ingediend')
        const type = db.types.find((t) => t.code === e.expense_type)!
        const errors = validateForSubmit(e, type, db.receipts.filter((r) => r.expense_id === id).length, db.settings.km_rate)
        if (errors.length) throw new Error(errors[0])
        Object.assign(e, { status: 'ingediend', submitted_at: nowIso(), fc_reviewed_by: null, fc_reviewed_at: null })
        log(db, id, 'ingediend')
      }),
    listAudit: (expenseId) => read((db) => db.audit.filter((a) => a.expense_id === expenseId)),

    listReceipts: (expenseId) =>
      read((db) =>
        db.receipts
          .filter((r) => r.expense_id === expenseId)
          .map(({ data_url: _d, ...r }) => r),
      ),
    uploadReceipt: async (expenseId, file, contentType) => {
      const data_url = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader()
        fr.onload = () => resolve(fr.result as string)
        fr.onerror = () => reject(fr.error)
        fr.readAsDataURL(file)
      })
      return mutate((db) => {
        const e = db.expenses.find((x) => x.id === expenseId)
        if (!e || e.employee_id !== me().id || !EDITABLE.includes(e.status)) throw new Error('Bon toevoegen is niet meer mogelijk')
        const r = { id: crypto.randomUUID(), expense_id: expenseId, storage_path: `demo/${crypto.randomUUID()}`, content_type: contentType, uploaded_at: nowIso(), data_url }
        db.receipts.push(r)
        const { data_url: _d, ...rest } = r
        return rest
      })
    },
    deleteReceipt: (receipt) =>
      mutate((db) => {
        const e = db.expenses.find((x) => x.id === receipt.expense_id)
        if (!e || e.status !== 'concept') throw new Error('Een bon van een ingediende declaratie kan niet worden verwijderd')
        db.receipts = db.receipts.filter((r) => r.id !== receipt.id)
      }),
    receiptUrl: async (receipt) => load().receipts.find((r) => r.id === receipt.id)?.data_url ?? '',

    listForFcReview: () => read((db) => (isFc(me()) ? db.expenses.filter((e) => e.status === 'ingediend') : [])),
    fcReview: (reviewIds, approve, reason) =>
      mutate((db) => {
        if (!isFc(me())) throw new Error('Alleen de financial controller mag dit beoordelen')
        if (!approve && !reason?.trim()) throw new Error('Geef een reden voor de afkeuring')
        const period = openPeriod(db.periods.map((p) => p.period))
        for (const id of reviewIds) {
          const e = db.expenses.find((x) => x.id === id)!
          if (e.status !== 'ingediend') throw new Error('Declaratie is niet (meer) ter beoordeling')
          Object.assign(e, {
            status: statusAfterFc(approve, e),
            fc_reviewed_by: me().id,
            fc_reviewed_at: nowIso(),
            fc_reason: reason ?? null,
            payroll_period: approve ? period : null,
          })
          log(db, id, approve ? 'goedgekeurd_fc' : 'afgekeurd_fc', reason ?? null)
        }
      }),
    listPayroll: (period) => read((db) => (isFc(me()) ? db.expenses.filter((e) => e.payroll_period === period) : [])),
    listPeriods: () => read((db) => db.periods),
    closePeriod: (period) =>
      mutate((db) => {
        if (!db.periods.some((p) => p.period === period)) db.periods.push({ period, closed_at: nowIso() })
      }),
    reopenPeriod: (period) =>
      mutate((db) => {
        db.periods = db.periods.filter((p) => p.period !== period)
      }),

    listForAmReview: () =>
      read((db) => db.expenses.filter((e) => e.account_manager_id === me().id && e.status === 'wacht_op_am')),
    amReview: (reviewIds, approve, recharge, reason) =>
      mutate((db) => {
        if (!approve && !reason?.trim()) throw new Error('Geef een reden voor de afkeuring')
        for (const id of reviewIds) {
          const e = db.expenses.find((x) => x.id === id)!
          if (e.account_manager_id !== me().id) throw new Error('Je bent niet de accountmanager van deze declaratie')
          if (!['wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd'].includes(e.status)) throw new Error('Kan niet (meer) worden beoordeeld')
          Object.assign(e, {
            status: approve ? 'am_goedgekeurd' : 'am_afgekeurd',
            recharge: approve && recharge,
            am_reviewed_by: me().id,
            am_reviewed_at: nowIso(),
            am_reason: reason ?? null,
          })
          log(db, id, !approve ? 'afgekeurd_am' : recharge ? 'goedgekeurd_am_doorbelasten' : 'goedgekeurd_am_niet_doorbelasten', reason ?? null)
        }
      }),
    listProjectExpenses: (projectId, from, to) =>
      read((db) =>
        db.expenses.filter(
          (e) =>
            e.project_id === projectId &&
            AM_VISIBLE.includes(e.status) &&
            canSee(me(), e) &&
            e.expense_date >= from &&
            e.expense_date <= to,
        ),
      ),
    markInvoiced: (invoiceIds, reference) =>
      mutate((db) => {
        for (const id of invoiceIds) {
          const e = db.expenses.find((x) => x.id === id)!
          if (e.status !== 'am_goedgekeurd' || !e.recharge) throw new Error('Niet goedgekeurd voor doorbelasten')
          Object.assign(e, { status: 'gefactureerd', invoiced_at: nowIso(), invoice_reference: reference ?? null })
          log(db, id, 'gefactureerd', reference ?? null)
        }
      }),

    async addressSuggestions(input) {
      await delay()
      const q = input.toLowerCase().trim()
      if (q.length < 2) return []
      return CITIES.map((c) => c[0]).filter((c) => c.toLowerCase().includes(q)).slice(0, 6)
    },
    async routeDistance(origin, destination) {
      await delay()
      const a = CITIES.find((c) => c[0] === origin)
      const b = CITIES.find((c) => c[0] === destination)
      if (!a || !b) throw new Error('Kies in de demo een adres uit de suggesties')
      // Benadering: hemelsbrede afstand × 1,25 (in productie: kortste route via Google Maps)
      return Math.round(haversine([a[1], a[2]], [b[1], b[2]]) * 1.25 * 10) / 10
    },
  }
}
