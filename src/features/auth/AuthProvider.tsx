import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/query'
import type { Tables } from '@/types/database.types'

type AuthState = {
  session: Session | null
  loading: boolean
  profile: Tables<'profiles'> | null
  organization: Tables<'organizations'> | null
  canWrite: boolean
  isAdmin: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const qc = useQueryClient()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (!s) qc.clear()
    })
    return () => sub.subscription.unsubscribe()
  }, [qc])

  const userId = session?.user.id
  const profileQ = useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').eq('id', userId!).single()),
  })
  const orgId = profileQ.data?.organization_id
  const orgQ = useQuery({
    queryKey: ['organization', orgId],
    enabled: !!orgId,
    queryFn: async () => unwrap(await supabase.from('organizations').select('*').eq('id', orgId!).single()),
  })

  const role = profileQ.data?.role
  const value: AuthState = {
    session,
    loading: sessionLoading || (!!userId && profileQ.isLoading),
    profile: profileQ.data ?? null,
    organization: orgQ.data ?? null,
    canWrite: role === 'admin' || role === 'teknisi',
    isAdmin: role === 'admin',
    signOut: async () => {
      await supabase.auth.signOut()
    },
    refreshProfile: async () => {
      await qc.invalidateQueries({ queryKey: ['profile'] })
      await qc.invalidateQueries({ queryKey: ['organization'] })
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return ctx
}
