import { describe, expect, it } from 'vitest'
import {
  deviatesFromRoute,
  expectedKm,
  loketLines,
  mileageAmount,
  openPeriod,
  payrollSummary,
  projectOverview,
  statusAfterFc,
  validateForSubmit,
} from './rules'
import { parseProjectRows } from './projectImport'
import type { Expense, ExpenseInput, ExpenseType } from './types'

const baseInput: ExpenseInput = {
  expense_type: 'maaltijd',
  expense_date: '2026-11-20',
  amount: 12.5,
  description: 'Lunch',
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

const meal: ExpenseType = {
  code: 'maaltijd',
  name: 'Maaltijdvergoeding',
  receipt_required: true,
  payroll_component: '7310',
  max_amount: 25,
  sort_order: 2,
  active: true,
}
const km: ExpenseType = { ...meal, code: 'kilometers', name: 'Kilometervergoeding', receipt_required: false, max_amount: null, payroll_component: '7300' }

function expense(over: Partial<Expense>): Expense {
  return {
    ...baseInput,
    id: crypto.randomUUID(),
    employee_id: 'e1',
    status: 'goedgekeurd_fc',
    km_rate: null,
    submitted_at: null,
    fc_reviewed_by: null,
    fc_reviewed_at: null,
    fc_reason: null,
    am_reviewed_by: null,
    am_reviewed_at: null,
    am_reason: null,
    recharge: null,
    payroll_period: '2026-11',
    invoiced_at: null,
    invoice_reference: null,
    created_at: '',
    updated_at: '',
    ...over,
  } as Expense
}

describe('kilometers', () => {
  it('verdubbelt bij retour', () => {
    expect(expectedKm(45.3, true)).toBe(90.6)
    expect(expectedKm(45.3, false)).toBe(45.3)
  })
  it('rekent bedrag af op centen', () => {
    expect(mileageAmount(90.6, 0.23)).toBe(20.84)
    expect(mileageAmount(null, 0.23)).toBe(0)
  })
  it('signaleert afwijking van de route', () => {
    expect(deviatesFromRoute({ km_calculated: 45.3, km_declared: 90.6, round_trip: true })).toBe(false)
    expect(deviatesFromRoute({ km_calculated: 45.3, km_declared: 100, round_trip: true })).toBe(true)
    expect(deviatesFromRoute({ km_calculated: null, km_declared: 100, round_trip: true })).toBe(false)
  })
})

describe('validateForSubmit', () => {
  it('eist bon en maximumbedrag', () => {
    expect(validateForSubmit(baseInput, meal, 0, 0.23, '2026-11-30')).toEqual(['Voeg een foto van het bonnetje toe'])
    const errors = validateForSubmit({ ...baseInput, amount: 30 }, meal, 1, 0.23, '2026-11-30')
    expect(errors).toHaveLength(1)
    expect(errors[0].replace(/\s/g, ' ')).toBe('Het bedrag is hoger dan het maximum van € 25,00')
    expect(validateForSubmit(baseInput, meal, 1, 0.23, '2026-11-30')).toEqual([])
  })
  it('eist reden bij afwijkende kilometers', () => {
    const input: ExpenseInput = {
      ...baseInput,
      expense_type: 'kilometers',
      amount: 0,
      from_address: 'Utrecht',
      to_address: 'Amsterdam',
      km_calculated: 45,
      km_declared: 60,
    }
    expect(validateForSubmit(input, km, 0, 0.23, '2026-11-30')).toEqual([
      'Geef een reden op waarom je afwijkt van de berekende route',
    ])
    expect(validateForSubmit({ ...input, km_deviation_reason: 'Omleiding' }, km, 0, 0.23, '2026-11-30')).toEqual([])
  })
  it('eist accountmanager bij project', () => {
    expect(validateForSubmit({ ...baseInput, project_id: 'p1' }, meal, 1, 0.23, '2026-11-30')).toContain(
      'Kies de accountmanager van het project',
    )
  })
})

describe('workflow', () => {
  it('stuurt projectkosten na FC door naar AM', () => {
    expect(statusAfterFc(true, { account_manager_id: 'am' })).toBe('wacht_op_am')
    expect(statusAfterFc(true, { account_manager_id: null })).toBe('goedgekeurd_fc')
    expect(statusAfterFc(false, { account_manager_id: 'am' })).toBe('afgekeurd_fc')
  })
  it('slaat afgesloten loonperiodes over', () => {
    const now = new Date(2026, 11, 15)
    expect(openPeriod([], now)).toBe('2026-12')
    expect(openPeriod(['2026-12'], now)).toBe('2027-01')
  })
})

describe('payrollSummary', () => {
  const people = [
    { id: 'e1', full_name: 'Emma', employee_number: '1001' },
    { id: 'e2', full_name: 'Bas', employee_number: '1002' },
  ]
  const expenses = [
    expense({ employee_id: 'e1', expense_type: 'kilometers', amount: 20.84, km_declared: 90.6 }),
    expense({ employee_id: 'e1', expense_type: 'maaltijd', amount: 12.5 }),
    expense({ employee_id: 'e1', expense_type: 'maaltijd', amount: 7.25, status: 'am_afgekeurd' }),
    expense({ employee_id: 'e2', expense_type: 'parkeren_zaak', amount: 6 }),
    expense({ employee_id: 'e2', expense_type: 'maaltijd', amount: 100, status: 'ingediend' }),
  ]
  const summary = payrollSummary(expenses, people)

  it('telt per medewerker per soort, alleen FC-goedgekeurd', () => {
    expect(summary.rows.map((r) => r.employee.full_name)).toEqual(['Bas', 'Emma'])
    const emma = summary.rows[1]
    expect(emma.totals.maaltijd).toBe(19.75)
    expect(emma.totals.kilometers).toBe(20.84)
    expect(emma.km).toBe(90.6)
    expect(emma.total).toBe(40.59)
    expect(summary.total).toBe(46.59)
  })
  it('maakt Loket-regels met looncomponent', () => {
    const lines = loketLines(summary, [meal, km], '2026-11')
    expect(lines).toContainEqual({
      personeelsnummer: '1001',
      naam: 'Emma',
      looncomponent: '7310',
      omschrijving: 'Maaltijdvergoeding',
      bedrag: 19.75,
      periode: '2026-11',
    })
    expect(lines).toHaveLength(3)
  })
})

describe('projectOverview', () => {
  it('telt alleen doorbelastbare kosten als doorbelasten', () => {
    const o = projectOverview(
      [
        expense({ employee_id: 'e1', amount: 10, status: 'am_goedgekeurd', recharge: true }),
        expense({ employee_id: 'e1', amount: 5, status: 'am_goedgekeurd', recharge: false }),
        expense({ employee_id: 'e1', amount: 7, status: 'gefactureerd', recharge: true }),
        expense({ employee_id: 'e1', amount: 3, status: 'wacht_op_am' }),
      ],
      [{ id: 'e1', full_name: 'Emma', email: '' }],
    )
    expect(o.total).toBe(25)
    expect(o.rechargeTotal).toBe(17)
    expect(o.openToInvoice).toBe(10)
  })
})

describe('parseProjectRows', () => {
  const ams = [{ id: 'am1', full_name: 'Arie de Vries', email: 'arie@bedrijf.nl' }]
  it('herkent kolommen en koppelt accountmanager', () => {
    const rows = parseProjectRows(
      [
        ['Projectnummer', 'Projectnaam', 'Klant', 'Accountmanager'],
        ['P-001', 'Implementatie', 'Klant BV', 'ARIE@bedrijf.nl'],
        ['P-002', 'Advies', 'Andere BV', 'Arie de Vries'],
        ['P-002', 'Dubbel', 'X', ''],
        ['P-003', 'Onbekend', 'Y', 'piet@bedrijf.nl'],
        ['', '', '', ''],
      ],
      ams,
    )
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({ project_number: 'P-001', client: 'Klant BV', account_manager_id: 'am1', error: null })
    expect(rows[1].account_manager_id).toBe('am1')
    expect(rows[2].error).toBe('Dubbel projectnummer in bestand')
    expect(rows[3].error).toContain('niet gevonden')
  })
  it('geeft duidelijke fout zonder projectnummerkolom', () => {
    expect(() => parseProjectRows([['Naam'], ['x']], ams)).toThrow('Projectnummer')
  })
})
