import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Api } from './types'
import type { Expense, ExpenseInput, Profile, Receipt } from '../lib/types'
import { AM_VISIBLE, DEFAULT_OFFICE_ADDRESS } from '../lib/rules'

const BUCKET = 'receipts'

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}
function checkError(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message)
}

const num = (v: unknown) => (v == null ? null : Number(v))
/** Postgres numeric komt als string binnen; zet om naar getallen. */
function toExpense(row: Record<string, unknown>): Expense {
  return {
    ...(row as unknown as Expense),
    amount: Number(row.amount),
    km_calculated: num(row.km_calculated),
    km_declared: num(row.km_declared),
    km_rate: num(row.km_rate),
  }
}

export function createSupabaseApi(url: string, anonKey: string): Api {
  const sb: SupabaseClient = createClient(url, anonKey)
  const origin = window.location.origin

  async function uid() {
    const { data } = await sb.auth.getUser()
    if (!data.user) throw new Error('Niet ingelogd')
    return data.user.id
  }

  async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.functions.invoke(fn, { body })
    if (error) {
      let msg = error.message
      try {
        const ctx = (error as { context?: Response }).context
        const parsed = ctx ? await ctx.json() : null
        if (parsed?.error) msg = parsed.error
      } catch {
        /* standaardmelding */
      }
      throw new Error(msg)
    }
    return data as T
  }

  return {
    mode: 'supabase',

    async currentProfile() {
      const { data } = await sb.auth.getSession()
      if (!data.session) return null
      const res = await sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle()
      return check(res) as Profile | null
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },
    async signInWithPassword(email, password) {
      checkError(await sb.auth.signInWithPassword({ email, password }))
    },
    async signInWithMagicLink(email) {
      checkError(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: origin } }))
    },
    async resetPassword(email) {
      checkError(await sb.auth.resetPasswordForEmail(email, { redirectTo: origin + '/wachtwoord' }))
    },
    async updatePassword(password) {
      checkError(await sb.auth.updateUser({ password }))
    },
    async signOut() {
      await sb.auth.signOut()
    },

    async listProfiles() {
      return check(await sb.from('profiles').select('*').order('full_name')) as Profile[]
    },
    async listAccountManagers() {
      return check(await sb.rpc('list_account_managers')) ?? []
    },
    async updateProfile(id, patch) {
      check(await sb.from('profiles').update(patch).eq('id', id))
    },
    async inviteUser(input) {
      await invoke('invite-user', { ...input, redirect_to: origin + '/wachtwoord' })
    },

    async listProjects() {
      return check(await sb.from('projects').select('*').order('project_number'))
    },
    async upsertProjects(rows) {
      if (rows.length === 0) return 0
      const data = check(
        await sb
          .from('projects')
          .upsert(
            rows.map((r) => ({ ...r, active: true, updated_at: new Date().toISOString() })),
            { onConflict: 'project_number' },
          )
          .select('id'),
      )
      return data?.length ?? 0
    },
    async setProjectActive(id, active) {
      check(await sb.from('projects').update({ active }).eq('id', id))
    },
    async listExpenseTypes() {
      const rows = check(await sb.from('expense_types').select('*').order('sort_order'))
      return rows.map((t) => ({ ...t, max_amount: num(t.max_amount) }))
    },
    async updateExpenseType(code, patch) {
      check(await sb.from('expense_types').update(patch).eq('code', code))
    },
    async getSettings() {
      const res = await sb.from('settings').select('km_rate, office_address').eq('id', 1).single()
      if (res.error) throw new Error(res.error.message)
      return { km_rate: Number(res.data.km_rate), office_address: res.data.office_address || DEFAULT_OFFICE_ADDRESS }
    },
    async updateSettings(patch) {
      check(await sb.from('settings').update(patch).eq('id', 1))
    },

    async listMyExpenses() {
      const id = await uid()
      const rows = check(
        await sb.from('expenses').select('*').eq('employee_id', id).order('expense_date', { ascending: false }),
      )
      return rows.map(toExpense)
    },
    async getExpense(id) {
      const row = check(await sb.from('expenses').select('*').eq('id', id).maybeSingle())
      return row ? toExpense(row) : null
    },
    async saveExpense(input: ExpenseInput) {
      const { id, ...fields } = input
      const res = id
        ? await sb.from('expenses').update(fields).eq('id', id).select().single()
        : await sb.from('expenses').insert({ id: crypto.randomUUID(), ...fields }).select().single()
      return toExpense(check(res))
    },
    async deleteExpense(id) {
      const receipts = check(await sb.from('receipts').select('storage_path').eq('expense_id', id))
      if (receipts.length) await sb.storage.from(BUCKET).remove(receipts.map((r) => r.storage_path))
      check(await sb.from('expenses').delete().eq('id', id))
    },
    async submitExpense(id) {
      check(await sb.rpc('submit_expense', { p_id: id }))
    },
    async listAudit(expenseId) {
      return check(await sb.from('audit_log').select('*').eq('expense_id', expenseId).order('at'))
    },

    async listReceipts(expenseId) {
      return check(await sb.from('receipts').select('*').eq('expense_id', expenseId).order('uploaded_at'))
    },
    async uploadReceipt(expenseId, file, contentType) {
      const id = await uid()
      const ext = contentType === 'application/pdf' ? 'pdf' : contentType.split('/')[1] || 'jpg'
      const path = `${id}/${expenseId}/${crypto.randomUUID()}.${ext}`
      check(await sb.storage.from(BUCKET).upload(path, file, { contentType, upsert: false }))
      const row = await sb
        .from('receipts')
        .insert({ expense_id: expenseId, storage_path: path, content_type: contentType })
        .select()
        .single()
      if (row.error) {
        await sb.storage.from(BUCKET).remove([path])
        throw new Error(row.error.message)
      }
      return row.data as Receipt
    },
    async deleteReceipt(receipt) {
      check(await sb.from('receipts').delete().eq('id', receipt.id))
      await sb.storage.from(BUCKET).remove([receipt.storage_path])
    },
    async receiptUrl(receipt) {
      const data = check(await sb.storage.from(BUCKET).createSignedUrl(receipt.storage_path, 60 * 10))
      return data.signedUrl
    },

    async listForFcReview() {
      const rows = check(await sb.from('expenses').select('*').eq('status', 'ingediend').order('submitted_at'))
      return rows.map(toExpense)
    },
    async fcReview(ids, approve, reason) {
      check(await sb.rpc('fc_review', { p_ids: ids, p_approve: approve, p_reason: reason ?? null }))
    },
    async listPayroll(period) {
      const rows = check(
        await sb.from('expenses').select('*').eq('payroll_period', period).order('expense_date'),
      )
      return rows.map(toExpense)
    },
    async listPeriods() {
      return check(await sb.from('payroll_periods').select('*').order('period', { ascending: false }))
    },
    async closePeriod(period) {
      check(await sb.rpc('close_payroll_period', { p_period: period }))
    },
    async reopenPeriod(period) {
      check(await sb.rpc('reopen_payroll_period', { p_period: period }))
    },

    async listForAmReview() {
      const id = await uid()
      const rows = check(
        await sb.from('expenses').select('*').eq('account_manager_id', id).eq('status', 'wacht_op_am').order('expense_date'),
      )
      return rows.map(toExpense)
    },
    async amReview(ids, approve, recharge, reason) {
      check(await sb.rpc('am_review', { p_ids: ids, p_approve: approve, p_recharge: recharge, p_reason: reason ?? null }))
    },
    async listProjectExpenses(projectId, from, to) {
      const rows = check(
        await sb
          .from('expenses')
          .select('*')
          .eq('project_id', projectId)
          .in('status', AM_VISIBLE)
          .gte('expense_date', from)
          .lte('expense_date', to)
          .order('expense_date'),
      )
      return rows.map(toExpense)
    },
    async markInvoiced(ids, reference) {
      check(await sb.rpc('mark_invoiced', { p_ids: ids, p_reference: reference ?? null }))
    },

    async addressSuggestions(input, sessionToken) {
      const res = await invoke<{ suggestions: string[] }>('maps', { action: 'autocomplete', input, sessionToken })
      return res.suggestions
    },
    async routeDistance(origin, destination) {
      const res = await invoke<{ km: number }>('maps', { action: 'route', origin, destination })
      return res.km
    },
  }
}
