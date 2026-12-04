import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { demoOrg } from './demo-data'
import { setCurrentOrg } from './store'
import { isSupabaseConfigured, supabase } from './supabase'
import type { Organization } from './types'

export interface AppUser { id: string; email: string; name: string }

interface AuthState {
  user: AppUser | null
  org: Organization | null
  loading: boolean
  demo: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (input: { name: string; email: string; password: string; business: string; phone: string }) => Promise<{ needsConfirm: boolean }>
  signInWithGoogle: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
  updateOrg: (patch: Partial<Organization>) => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)
const DEMO_KEY = 'whatswins-demo-user'

function readDemoUser(): AppUser | null {
  try { const raw = localStorage.getItem(DEMO_KEY); return raw ? JSON.parse(raw) : null } catch { return null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(isSupabaseConfigured ? null : readDemoUser())
  const [org, setOrg] = useState<Organization | null>(isSupabaseConfigured ? null : demoOrg)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  const loadOrg = useCallback(async (u: AppUser, businessName?: string) => {
    if (!supabase) return
    const { data } = await supabase.from('org_members').select('organizations(*)').eq('user_id', u.id).limit(1).maybeSingle()
    let o = (data?.organizations ?? null) as Organization | null
    if (!o) {
      const { data: created, error } = await supabase.rpc('create_organization', { org_name: businessName || `${u.name}'s business` })
      if (error) throw error
      o = created as Organization
    }
    setOrg(o)
    setCurrentOrg(o.id)
  }, [])

  useEffect(() => {
    if (!supabase) { setCurrentOrg(demoOrg.id); return }
    const apply = async (session: Awaited<ReturnType<NonNullable<typeof supabase>['auth']['getSession']>>['data']['session']) => {
      if (!session) { setUser(null); setOrg(null); setCurrentOrg(null); setLoading(false); return }
      const meta = session.user.user_metadata ?? {}
      const u: AppUser = { id: session.user.id, email: session.user.email ?? '', name: meta.full_name ?? meta.name ?? session.user.email?.split('@')[0] ?? 'there' }
      setUser(u)
      try { await loadOrg(u, meta.business_name) } finally { setLoading(false) }
    }
    supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => { void apply(session) })
    return () => sub.subscription.unsubscribe()
  }, [loadOrg])

  const value: AuthState = {
    user, org, loading, demo: !isSupabaseConfigured,
    async signIn(email, password) {
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        return
      }
      const u = { id: 'u0', email, name: email.split('@')[0] }
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(u)) } catch { /* ignore */ }
      setUser(u)
    },
    async signUp({ name, email, password, business, phone }) {
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: name, business_name: business, phone }, emailRedirectTo: window.location.origin + '/app' },
        })
        if (error) throw error
        return { needsConfirm: !data.session }
      }
      const u = { id: 'u0', email, name }
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(u)) } catch { /* ignore */ }
      setUser(u)
      setOrg({ ...demoOrg, name: business || demoOrg.name })
      return { needsConfirm: false }
    },
    async signInWithGoogle() {
      if (!supabase) { await value.signIn('owner@chandnisarees.example', 'demo'); return }
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/app' } })
      if (error) throw error
    },
    async resetPassword(email) {
      if (!supabase) return
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/login' })
      if (error) throw error
    },
    async signOut() {
      if (supabase) await supabase.auth.signOut()
      try { localStorage.removeItem(DEMO_KEY) } catch { /* ignore */ }
      setUser(null)
    },
    async updateOrg(patch) {
      if (!org) return
      if (supabase) {
        const { error } = await supabase.from('organizations').update(patch).eq('id', org.id)
        if (error) throw error
      }
      setOrg({ ...org, ...patch })
    },
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
