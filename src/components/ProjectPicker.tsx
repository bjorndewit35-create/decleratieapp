import { useMemo, useState } from 'react'
import type { Project } from '../lib/types'
import { Input } from './ui'

/** Zoeken op projectnummer, naam of klant. */
export function ProjectPicker({
  projects,
  value,
  onChange,
  disabled,
}: {
  projects: Project[]
  value: string | null
  onChange: (p: Project | null) => void
  disabled?: boolean
}) {
  const selected = projects.find((p) => p.id === value) ?? null
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const matches = useMemo(() => {
    const q = query.toLowerCase().trim()
    return projects
      .filter((p) => p.active)
      .filter((p) => !q || `${p.project_number} ${p.name} ${p.client}`.toLowerCase().includes(q))
      .slice(0, 8)
  }, [projects, query])

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
        <div className="min-w-0">
          <div className="font-medium">{selected.project_number}</div>
          <div className="truncate text-sm text-slate-500">
            {selected.name} · {selected.client}
          </div>
        </div>
        {!disabled && (
          <button type="button" className="shrink-0 text-sm text-brand-600" onClick={() => onChange(null)}>
            Wijzigen
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="relative">
      <Input
        value={query}
        disabled={disabled}
        placeholder="Zoek op projectnummer, naam of klant"
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {matches.length === 0 && <li className="px-3 py-2.5 text-sm text-slate-500">Geen project gevonden</li>}
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-brand-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(p)
                  setQuery('')
                  setOpen(false)
                }}
              >
                <div className="text-sm font-medium">{p.project_number}</div>
                <div className="text-xs text-slate-500">
                  {p.name} · {p.client}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
