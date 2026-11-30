import type {
  AuditEntry,
  Expense,
  ExpenseInput,
  ExpenseType,
  PayrollPeriod,
  PersonRef,
  Profile,
  Project,
  Receipt,
  Role,
  Settings,
} from '../lib/types'

export interface InviteInput {
  email: string
  full_name: string
  employee_number: string | null
  roles: Role[]
}

export interface Api {
  readonly mode: 'supabase' | 'demo'

  // Inloggen
  currentProfile(): Promise<Profile | null>
  onAuthChange(cb: () => void): () => void
  signInWithPassword(email: string, password: string): Promise<void>
  signInWithMagicLink(email: string): Promise<void>
  resetPassword(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  signOut(): Promise<void>

  // Gebruikers
  listProfiles(): Promise<Profile[]>
  listAccountManagers(): Promise<PersonRef[]>
  updateProfile(id: string, patch: Partial<Pick<Profile, 'full_name' | 'employee_number' | 'roles' | 'active'>>): Promise<void>
  inviteUser(input: InviteInput): Promise<void>

  // Stamgegevens
  listProjects(): Promise<Project[]>
  upsertProjects(rows: Omit<Project, 'id' | 'active'>[]): Promise<number>
  setProjectActive(id: string, active: boolean): Promise<void>
  listExpenseTypes(): Promise<ExpenseType[]>
  updateExpenseType(code: string, patch: Partial<Omit<ExpenseType, 'code'>>): Promise<void>
  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<void>

  // Declaraties
  listMyExpenses(): Promise<Expense[]>
  getExpense(id: string): Promise<Expense | null>
  saveExpense(input: ExpenseInput): Promise<Expense>
  deleteExpense(id: string): Promise<void>
  submitExpense(id: string): Promise<void>
  listAudit(expenseId: string): Promise<AuditEntry[]>

  // Bonnetjes
  listReceipts(expenseId: string): Promise<Receipt[]>
  uploadReceipt(expenseId: string, file: Blob, contentType: string): Promise<Receipt>
  deleteReceipt(receipt: Receipt): Promise<void>
  receiptUrl(receipt: Receipt): Promise<string>

  // Financial controller
  listForFcReview(): Promise<Expense[]>
  fcReview(ids: string[], approve: boolean, reason?: string): Promise<void>
  listPayroll(period: string): Promise<Expense[]>
  listPeriods(): Promise<PayrollPeriod[]>
  closePeriod(period: string): Promise<void>
  reopenPeriod(period: string): Promise<void>

  // Accountmanager
  listForAmReview(): Promise<Expense[]>
  amReview(ids: string[], approve: boolean, recharge: boolean, reason?: string): Promise<void>
  listProjectExpenses(projectId: string, from: string, to: string): Promise<Expense[]>
  markInvoiced(ids: string[], reference?: string): Promise<void>

  // Kaarten
  addressSuggestions(input: string, sessionToken: string): Promise<string[]>
  routeDistance(origin: string, destination: string): Promise<number>
}
