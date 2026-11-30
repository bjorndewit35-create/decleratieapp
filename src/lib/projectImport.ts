import type { PersonRef } from './types'

export interface ImportedProject {
  project_number: string
  name: string
  client: string
  account_manager_email: string
  account_manager_id: string | null
  error: string | null
}

const ALIASES: Record<keyof Omit<ImportedProject, 'account_manager_id' | 'error'>, string[]> = {
  project_number: ['projectnummer', 'project nummer', 'projectnr', 'project nr', 'nummer', 'project', 'code', 'projectcode'],
  name: ['projectnaam', 'project naam', 'naam', 'omschrijving', 'name'],
  client: ['klant', 'klantnaam', 'debiteur', 'opdrachtgever', 'client', 'customer'],
  account_manager_email: [
    'accountmanager',
    'account manager',
    'e-mail accountmanager',
    'email accountmanager',
    'accountmanager e-mail',
    'accountmanager email',
    'am',
    'email',
    'e-mail',
  ],
}

const normalize = (s: string) => s.toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Zoekt bij elke veldnaam de best passende kolom in het bestand. */
export function mapColumns(headers: string[]) {
  const norm = headers.map(normalize)
  const result: Partial<Record<keyof typeof ALIASES, number>> = {}
  for (const [field, aliases] of Object.entries(ALIASES) as [keyof typeof ALIASES, string[]][]) {
    for (const alias of aliases) {
      const i = norm.indexOf(alias)
      if (i >= 0 && !Object.values(result).includes(i)) {
        result[field] = i
        break
      }
    }
  }
  return result
}

/**
 * Zet rijen (eerste rij = kolomkoppen) om naar projecten en koppelt de accountmanager
 * op e-mailadres of volledige naam.
 */
export function parseProjectRows(rows: unknown[][], accountManagers: PersonRef[]): ImportedProject[] {
  if (rows.length < 2) return []
  const headers = rows[0].map((h) => String(h ?? ''))
  const cols = mapColumns(headers)
  if (cols.project_number == null) {
    throw new Error('Geen kolom "Projectnummer" gevonden in het bestand')
  }
  const cell = (row: unknown[], i: number | undefined) => (i == null ? '' : String(row[i] ?? '').trim())
  const seen = new Set<string>()

  return rows
    .slice(1)
    .filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
    .map((row) => {
      const amRaw = cell(row, cols.account_manager_email)
      const am = accountManagers.find(
        (p) => p.email.toLowerCase() === amRaw.toLowerCase() || normalize(p.full_name) === normalize(amRaw),
      )
      const project_number = cell(row, cols.project_number)
      let error: string | null = null
      if (!project_number) error = 'Projectnummer ontbreekt'
      else if (seen.has(project_number)) error = 'Dubbel projectnummer in bestand'
      else if (amRaw && !am) error = `Accountmanager "${amRaw}" niet gevonden`
      seen.add(project_number)
      return {
        project_number,
        name: cell(row, cols.name),
        client: cell(row, cols.client),
        account_manager_email: amRaw,
        account_manager_id: am?.id ?? null,
        error,
      }
    })
}
