import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { Input } from './ui'

/** Adresveld met suggesties (Google Places via de server, of de demo-lijst). */
export function AddressInput({
  value,
  onChange,
  onPick,
  placeholder,
  disabled,
  id,
}: {
  value: string
  onChange: (v: string) => void
  onPick: (v: string) => void
  placeholder?: string
  disabled?: boolean
  id?: string
}) {
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const session = useMemo(() => crypto.randomUUID(), [])
  const typed = useRef(false)

  useEffect(() => {
    if (!typed.current || value.trim().length < 2) {
      setSuggestions([])
      return
    }
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const s = await api.addressSuggestions(value, session)
        if (!cancelled) setSuggestions(s)
      } catch {
        if (!cancelled) setSuggestions([])
      }
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [value, session])

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          typed.current = true
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {suggestions.map((s) => (
            <li key={s}>
              <button
                type="button"
                className="block w-full px-3 py-2.5 text-left text-sm hover:bg-brand-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  typed.current = false
                  onPick(s)
                  setSuggestions([])
                  setOpen(false)
                }}
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
