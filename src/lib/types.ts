export type Role = 'medewerker' | 'accountmanager' | 'financial_controller'

export type ExpenseStatus =
  | 'concept'
  | 'ingediend'
  | 'afgekeurd_fc'
  | 'goedgekeurd_fc'
  | 'wacht_op_am'
  | 'am_goedgekeurd'
  | 'am_afgekeurd'
  | 'gefactureerd'

export type ExpenseTypeCode = 'kilometers' | 'maaltijd' | 'intermediair' | 'parkeren_prive' | 'parkeren_zaak'

export interface Profile {
  id: string
  full_name: string
  email: string
  employee_number: string | null
  roles: Role[]
  active: boolean
}

export interface PersonRef {
  id: string
  full_name: string
  email: string
}

export interface Project {
  id: string
  project_number: string
  name: string
  client: string
  account_manager_id: string | null
  active: boolean
}

export interface ExpenseType {
  code: ExpenseTypeCode
  name: string
  receipt_required: boolean
  payroll_component: string
  max_amount: number | null
  sort_order: number
  active: boolean
}

export interface Settings {
  km_rate: number
  /** Kantooradres, met één tik in te vullen als start- of eindadres */
  office_address: string
}

/** Velden die een medewerker zelf invult. */
export interface ExpenseInput {
  id?: string
  expense_type: ExpenseTypeCode
  expense_date: string
  amount: number
  description: string
  project_id: string | null
  account_manager_id: string | null
  from_address: string | null
  to_address: string | null
  round_trip: boolean
  km_calculated: number | null
  km_declared: number | null
  km_deviation_reason: string | null
  location: string | null
  supplier: string | null
  license_plate: string | null
}

export interface Expense extends Required<Omit<ExpenseInput, 'id'>> {
  id: string
  employee_id: string
  status: ExpenseStatus
  km_rate: number | null
  submitted_at: string | null
  fc_reviewed_by: string | null
  fc_reviewed_at: string | null
  fc_reason: string | null
  am_reviewed_by: string | null
  am_reviewed_at: string | null
  am_reason: string | null
  recharge: boolean | null
  payroll_period: string | null
  invoiced_at: string | null
  invoice_reference: string | null
  created_at: string
  updated_at: string
}

export interface Receipt {
  id: string
  expense_id: string
  storage_path: string
  content_type: string
  uploaded_at: string
}

export interface AuditEntry {
  id: number
  expense_id: string
  action: string
  actor_id: string | null
  at: string
  comment: string | null
}

export interface PayrollPeriod {
  period: string
  closed_at: string
}
