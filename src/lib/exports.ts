import type { Expense, ExpenseType, PersonRef, Project } from './types'
import { STATUS_LABELS, TYPE_LABELS, TYPE_ORDER, formatPeriod, loketLines, payrollSummary, projectOverview } from './rules'

interface DownloadsApi {
  save(request: { filename: string; data: Blob }): Promise<unknown>
}
type ClaudeHost = { claude?: { use?: (name: string) => Promise<unknown> } }

/**
 * Biedt een bestand aan. Binnen een Claude-artifact gaat dat via de downloads-functie van
 * de viewer (die vraagt de gebruiker om bevestiging); daarbuiten via een gewone download.
 */
async function download(blob: Blob, filename: string) {
  const host = (window as unknown as ClaudeHost).claude
  if (host?.use) {
    const downloads = (await host.use('downloads')) as DownloadsApi | null
    if (downloads) {
      try {
        await downloads.save({ filename, data: blob })
      } catch (e) {
        const code = (e as { code?: string }).code
        if (code === 'declined') return
        if (code === 'host_unavailable') throw new Error('Opslaan kan niet in deze app. Open de demo in een browser of op een computer.')
        if (code === 'rate_limited') throw new Error('Er staat al een opslagvraag open. Probeer het zo nog eens.')
        throw new Error('Het bestand kon niet worden opgeslagen.')
      }
      return
    }
    throw new Error('Bestanden opslaan is in deze weergave niet beschikbaar.')
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** CSV met puntkomma en decimale komma: opent direct goed in Nederlandse Excel. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v == null) return ''
    if (typeof v === 'number') return v.toFixed(2).replace('.', ',')
    // Voorkom dat Excel tekst als formule uitvoert
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
    return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n')
}

export async function downloadLoketCsv(summary: ReturnType<typeof payrollSummary>, types: ExpenseType[], period: string) {
  const lines = loketLines(summary, types, period)
  const csv = toCsv([
    ['Personeelsnummer', 'Naam', 'Looncomponent', 'Omschrijving', 'Bedrag', 'Periode'],
    ...lines.map((l) => [l.personeelsnummer, l.naam, l.looncomponent, l.omschrijving, l.bedrag, l.periode]),
  ])
  await download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `declaraties-loket-${period}.csv`)
}

const euroFmt = '€ #,##0.00'

export async function downloadPayrollExcel(
  expenses: Expense[],
  summary: ReturnType<typeof payrollSummary>,
  types: ExpenseType[],
  people: PersonRef[],
  projects: Project[],
  period: string,
) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const typeName = (c: string) => types.find((t) => t.code === c)?.name ?? TYPE_LABELS[c as keyof typeof TYPE_LABELS]

  const ws = wb.addWorksheet('Overzicht')
  ws.addRow([`Declaraties loonadministratie ${formatPeriod(period)}`]).font = { bold: true, size: 14 }
  ws.addRow([])
  const header = ws.addRow(['Personeelsnr', 'Medewerker', ...TYPE_ORDER.map(typeName), 'Kilometers', 'Totaal'])
  header.font = { bold: true }
  const comps = ws.addRow(['', 'Looncomponent', ...TYPE_ORDER.map((c) => types.find((t) => t.code === c)?.payroll_component ?? ''), '', ''])
  comps.font = { italic: true, color: { argb: 'FF666666' } }
  for (const r of summary.rows) {
    ws.addRow([r.employee.employee_number ?? '', r.employee.full_name, ...TYPE_ORDER.map((c) => r.totals[c]), r.km, r.total])
  }
  const tot = ws.addRow(['', 'Totaal', ...TYPE_ORDER.map((c) => summary.totals[c]), summary.km, summary.total])
  tot.font = { bold: true }
  ws.columns.forEach((col, i) => {
    col.width = i === 1 ? 26 : 16
    if (i >= 2 && i < 2 + TYPE_ORDER.length) col.numFmt = euroFmt
    if (i === 2 + TYPE_ORDER.length + 1) col.numFmt = euroFmt
  })

  const ds = wb.addWorksheet('Details')
  const person = (id: string | null) => people.find((p) => p.id === id)?.full_name ?? ''
  ds.addRow(['Medewerker', 'Datum', 'Soort', 'Omschrijving', 'Bedrag', 'Km', 'Van', 'Naar', 'Project', 'Klant', 'Accountmanager', 'Doorbelasten', 'Status']).font = { bold: true }
  for (const e of expenses) {
    const p = projects.find((x) => x.id === e.project_id)
    ds.addRow([
      person(e.employee_id),
      new Date(e.expense_date + 'T12:00:00'),
      typeName(e.expense_type),
      e.description,
      e.amount,
      e.km_declared ?? '',
      e.from_address ?? '',
      e.to_address ?? '',
      p?.project_number ?? '',
      p?.client ?? '',
      person(e.account_manager_id),
      e.recharge == null ? '' : e.recharge ? 'Ja' : 'Nee',
      STATUS_LABELS[e.status],
    ])
  }
  ds.getColumn(2).numFmt = 'dd-mm-yyyy'
  ds.getColumn(5).numFmt = euroFmt
  ds.columns.forEach((c) => (c.width = 16))
  ds.getColumn(4).width = 32

  const buf = await wb.xlsx.writeBuffer()
  await download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `declaraties-${period}.xlsx`)
}

export async function downloadProjectExcel(
  project: Project,
  overview: ReturnType<typeof projectOverview>,
  types: ExpenseType[],
  from: string,
  to: string,
) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Projectkosten')
  ws.addRow([`${project.project_number} · ${project.name}`]).font = { bold: true, size: 14 }
  ws.addRow([`Klant: ${project.client}`])
  ws.addRow([`Periode: ${from} t/m ${to}`])
  ws.addRow([])
  ws.addRow(['Medewerker', 'Datum', 'Soort', 'Omschrijving', 'Km', 'Bedrag', 'Doorbelasten', 'Gefactureerd']).font = { bold: true }
  for (const g of overview.groups) {
    for (const e of g.expenses) {
      ws.addRow([
        g.employee.full_name,
        new Date(e.expense_date + 'T12:00:00'),
        types.find((t) => t.code === e.expense_type)?.name ?? e.expense_type,
        e.description,
        e.km_declared ?? '',
        e.amount,
        e.recharge ? 'Ja' : e.status === 'wacht_op_am' ? 'Nog beoordelen' : 'Nee',
        e.invoice_reference ?? (e.status === 'gefactureerd' ? 'Ja' : ''),
      ])
    }
  }
  ws.addRow([])
  ws.addRow(['', '', '', 'Totaal doorbelasten', '', overview.rechargeTotal]).font = { bold: true }
  ws.getColumn(2).numFmt = 'dd-mm-yyyy'
  ws.getColumn(6).numFmt = euroFmt
  ws.columns.forEach((c) => (c.width = 16))
  ws.getColumn(4).width = 34
  const buf = await wb.xlsx.writeBuffer()
  await download(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `projectkosten-${project.project_number}-${from}-${to}.xlsx`,
  )
}

/** Leest een CSV- of Excel-bestand als rijen. */
export async function readSheet(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
    const { default: Papa } = await import('papaparse')
    const text = await file.text()
    return Papa.parse<unknown[]>(text, { skipEmptyLines: true, delimiter: '' }).data
  }
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets[0]
  if (!ws) return []
  const rows: unknown[][] = []
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values = (row.values as unknown[]).slice(1).map((v) => {
      if (v && typeof v === 'object') {
        const o = v as { text?: string; result?: unknown; richText?: { text: string }[] }
        if (o.richText) return o.richText.map((t) => t.text).join('')
        if (o.text) return o.text
        if (o.result != null) return o.result
      }
      return v
    })
    rows.push(values)
  })
  return rows
}
