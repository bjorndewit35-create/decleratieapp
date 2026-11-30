import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api'
import type { ExpenseType, PersonRef, Profile, Project } from './lib/types'

export const useExpenseTypes = () => useQuery({ queryKey: ['types'], queryFn: api.listExpenseTypes, staleTime: 60_000 })
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: api.getSettings, staleTime: 60_000 })
export const useProjects = () => useQuery({ queryKey: ['projects'], queryFn: api.listProjects, staleTime: 60_000 })
export const useAccountManagers = () =>
  useQuery({ queryKey: ['account-managers'], queryFn: api.listAccountManagers, staleTime: 60_000 })
export const useProfiles = () => useQuery({ queryKey: ['profiles'], queryFn: api.listProfiles })

export function useLookup() {
  const types = useExpenseTypes()
  const projects = useProjects()
  const ams = useAccountManagers()
  const profiles = useProfiles()
  return useMemo(() => {
    const typeMap = new Map<string, ExpenseType>((types.data ?? []).map((t) => [t.code, t]))
    const projectMap = new Map<string, Project>((projects.data ?? []).map((p) => [p.id, p]))
    const people = new Map<string, PersonRef | Profile>()
    for (const p of ams.data ?? []) people.set(p.id, p)
    for (const p of profiles.data ?? []) people.set(p.id, p)
    return {
      type: (code: string) => typeMap.get(code),
      project: (id: string | null) => (id ? projectMap.get(id) : undefined),
      person: (id: string | null) => (id ? people.get(id) : undefined),
      people: [...people.values()],
      ready: !!types.data && !!projects.data,
    }
  }, [types.data, projects.data, ams.data, profiles.data])
}

/** Mutatie die daarna alle declaratielijsten ververst. */
export function useExpenseMutation<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    // Wachten tot de lijsten ververst zijn, zodat het volgende scherm meteen klopt
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['expenses'] }),
        qc.invalidateQueries({ queryKey: ['expense'] }),
        qc.invalidateQueries({ queryKey: ['receipts'] }),
        qc.invalidateQueries({ queryKey: ['audit'] }),
      ]),
  })
}
