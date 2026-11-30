import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import type { Profile } from './lib/types'

interface AuthState {
  profile: Profile | null
  loading: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState>({ profile: null, loading: true, refresh: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const qc = useQueryClient()

  const refresh = useCallback(async () => {
    try {
      setProfile(await api.currentProfile())
    } catch {
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    return api.onAuthChange(() => {
      qc.clear()
      refresh()
    })
  }, [refresh, qc])

  return <AuthContext.Provider value={{ profile, loading, refresh }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

/** Ingelogd profiel; alleen te gebruiken binnen beveiligde pagina's. */
export function useMe(): Profile {
  const { profile } = useAuth()
  if (!profile) throw new Error('Niet ingelogd')
  return profile
}
