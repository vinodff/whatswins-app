import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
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
  recovering: boolean
  finishRecovery: (password: string) => Promise<void>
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

  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    const client = supabase
    if (!client) { setCurrentOrg(demoOrg.id); return }

    let activeUser: string | null = null
    let generation = 0
    async function loadWorkspace(u: AppUser, business: string | undefined, request: number) {
      const { data, error } = await client!.from('org_members').select('organizations(*)').eq('user_id', u.id).limit(1).maybeSingle()
      if (request !== generation) return
      if (error) throw error
      let workspace = data?.organizations as Organization | undefined
      // A failed lookup or an unreadable existing membership must never create a new workspace.
      if (!data) {
        const created = await client!.rpc('create_organization', { org_name: business || `${u.name}'s business` })
        if (created.error) throw created.error
        workspace = created.data as Organization
      }
      if (request !== generation) return
      if (!workspace?.id) throw new Error('Could not load your workspace')
      setCurrentOrg(workspace.id)
      setOrg(workspace)
      setLoading(false)
    }

    // INITIAL_SESSION covers page loads. Repeated sign-in events for the same user
    // (including tab focus) must not run the workspace creation flow twice.
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (!session) {
        generation++
        activeUser = null
        setRecovering(false)
        setUser(null)
        setOrg(null)
        setCurrentOrg(null)
        setLoading(false)
        return
      }
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (activeUser === session.user.id) return
      if (event !== 'PASSWORD_RECOVERY') setRecovering(false)
      const meta = session.user.user_metadata ?? {}
      const u = { id: session.user.id, email: session.user.email ?? '', name: meta.full_name ?? meta.name ?? session.user.email?.split('@')[0] ?? 'there' }
      activeUser = u.id
      const request = ++generation
      setLoading(true)
      setOrg(null)
      setCurrentOrg(null)
      setUser(u)
      // Defer Supabase queries until the auth event has released its session lock.
      queueMicrotask(() => {
        if (request !== generation) return
        void loadWorkspace(u, meta.business_name, request).catch(() => {
          if (request === generation) { activeUser = null; setLoading(false) }
        })
      })
    })
    return () => { generation++; sub.subscription.unsubscribe() }
  }, [])

  const value: AuthState = {
    user, org, loading, demo: !isSupabaseConfigured, recovering,
    async finishRecovery(password) {
      if (!supabase || !recovering) throw new Error('Open the link in your password reset email first.')
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setRecovering(false)
    },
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
      if (supabase) {
        const { error } = await supabase.auth.signOut()
        if (error) throw error
      }
      try { localStorage.removeItem(DEMO_KEY) } catch { /* ignore */ }
      setUser(null)
    },
    async updateOrg(patch) {
      if (!org) return
      if (supabase) {
        const { error } = await supabase.from('organizations').update(patch).eq('id', org.id).select('id').single()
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
