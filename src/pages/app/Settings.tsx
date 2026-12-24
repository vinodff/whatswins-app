import clsx from 'clsx'
import { Plus, Sparkles, Trash } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useWhatsApp } from '../../lib/whatsapp'
import { pairingBlocked, pairingHelp } from '../../lib/embeddedSignup'
import { ConnectionNotice } from '../../components/app/ConnectionNotice'
import { PLANS } from '../../content'
import { aiStatus, aiTestAgent, buyPlan, inviteTeammate, live, planUsage, type AiStatus, type PlanUsage } from '../../lib/actions'
import { useAuth } from '../../lib/auth'
import { CHECKOUT_OPEN, TRIAL_NOTE } from '../../lib/launch'
import { supabase } from '../../lib/supabase'
import { inr } from '../../lib/format'
import { db, invoke, useTable } from '../../lib/store'
import type { TeamMember } from '../../lib/types'
import { feeTotal, useAnalytics } from '../../lib/useAnalytics'
import { Avatar, Badge, Button, PageHeader, Panel, Tabs, Toggle, useToast } from '../../components/ui'

/** In a live workspace, plan checkout stays closed until the Razorpay keys are set (see lib/launch). */
const checkoutClosed = !!supabase && !CHECKOUT_OPEN

type Tab = 'number' | 'team' | 'hours' | 'ai' | 'replies' | 'billing'
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function Settings() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const tab: Tab = requested === 'team' || requested === 'hours' || requested === 'ai' || requested === 'replies' || requested === 'billing' ? requested : 'number'
  const setTab = (value: Tab) => setParams(value === 'number' ? {} : { tab: value })
  return (
    <div className="mx-auto max-w-[1000px]">
      <PageHeader title="Settings" />
      <Tabs className="mb-6" value={tab} onChange={setTab} items={[{ value: 'number', label: 'WhatsApp number' }, { value: 'team', label: 'Team' }, { value: 'hours', label: 'Hours and away' }, { value: 'ai', label: 'AI agent' }, { value: 'replies', label: 'Saved replies' }, { value: 'billing', label: 'Plan and billing' }]} />
      {tab === 'number' && <NumberTab />}
      {tab === 'team' && <TeamTab />}
      {tab === 'hours' && <HoursTab />}
      {tab === 'ai' && <AiTab />}
      {tab === 'replies' && <RepliesTab />}
      {tab === 'billing' && <BillingTab />}
    </div>
  )
}

type MetaHealth = {
  status: string
  platform?: string
  phoneApp?: boolean
  verification?: string
  messaging?: string
  codes: number[]
  issues?: { code: number; severity?: string; description: string; suggestion: string }[]
  subscribed: boolean | null
}

function NumberTab() {
  const { rows, loading, error, primary } = useWhatsApp()
  const { user } = useAuth()
  const team = useTable('team_members')
  const canCheck = !!supabase && team.rows.some(m => m.user_id === user?.id && (m.role === 'owner' || m.role === 'admin'))
  const [checking, setChecking] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, MetaHealth | string>>({})
  async function check(id: string) {
    if (checking) return
    setChecking(id)
    try {
      const result = await invoke<MetaHealth>('wa-health', { account_id: id })
      setResults(current => ({ ...current, [id]: result }))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not check this number. Try again.'
      setResults(current => ({ ...current, [id]: message }))
    } finally { setChecking(null) }
  }
  if (loading || error) return <ConnectionNotice />
  if (!rows.length) return <Panel className="p-6"><h2 className="text-lg font-bold">No number connected</h2><p className="mt-1 text-ink-2">Connect a WhatsApp number to start sending.</p><Link to="/app/onboarding" className="mt-4 inline-flex h-11 items-center rounded-full bg-leaf px-5 font-semibold text-white">Connect number</Link></Panel>
  return (
    <div className="space-y-4">
      {rows.map((a) => (
        <Panel key={a.id} className="p-6">
          <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold">{a.display_name}</h2><Badge tone={a.status === 'connected' ? 'green' : 'amber'} className="capitalize">{a.status}</Badge>{a.coexistence && a.status === 'connected' && <Badge tone="blue">Also on WhatsApp Business app</Badge>}</div>
          <p className="mt-1 text-lg tabular-nums">{a.phone}</p>
          {a.status === 'pending' && <p className="mt-3 rounded-xl bg-mist p-4 text-ink-2">{a.coexistence ? 'Phone approval is pending. Check the connection before repeating signup. Keep WhatsApp Business installed.' : 'Finish setup with Meta before sending or receiving messages.'} <Link className="font-semibold underline" to={primary ? '/app/onboarding?add=1' : '/app/onboarding'}>Resume setup</Link></p>}
          {a.status === 'connected' && <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-sm text-ink-3">Quality rating</dt><dd className="mt-1 flex items-center gap-2 font-semibold"><span className={clsx('h-3 w-3 rounded-full', { green: 'bg-leaf', yellow: 'bg-marigold', red: 'bg-rose' }[a.quality])} />{a.quality === 'green' ? 'High' : a.quality === 'yellow' ? 'Medium' : 'Low'}</dd></div>
            <div><dt className="text-sm text-ink-3">Messaging limit</dt><dd className="mt-1 font-semibold">{a.messaging_tier} new customers</dd></div>
            <div><dt className="text-sm text-ink-3">Display name</dt><dd className="mt-1 font-semibold capitalize">{a.verified_name_status}</dd></div>
            <div><dt className="text-sm text-ink-3">Phone number ID</dt><dd className="mt-1 font-mono text-sm">{a.phone_number_id}</dd></div>
          </dl>}
          {canCheck && a.status !== 'disconnected' && <div className="mt-4 space-y-3">
            <Button variant="outline" disabled={!!checking} onClick={() => void check(a.id)}>{checking === a.id ? 'Checking with Meta…' : 'Check connection with Meta'}</Button>
            {results[a.id] && <HealthResult result={results[a.id]} keepApp={a.coexistence} />}
          </div>}
          {a.status === 'connected' && <p className="mt-5 rounded-xl bg-mist px-4 py-3 text-[15px] text-ink-2">Keep quality high by messaging only people who opted in. ConvoWins stops marketing messages to anyone who replies STOP.</p>}
        </Panel>
      ))}
      {(primary || !rows.some(a => a.status === 'pending')) && <Link to={primary ? '/app/onboarding?add=1' : '/app/onboarding'} className="inline-flex items-center gap-2 font-semibold text-forest underline"><Plus size={16} />{primary ? 'Add another number' : 'Connect number'}</Link>}
    </div>
  )
}

function HealthResult({ result, keepApp }: { result: MetaHealth | string; keepApp: boolean }) {
  if (typeof result === 'string') return <p role="alert" className="text-rose">{result}</p>
  const unpaired = pairingBlocked(keepApp, result)
  const details = [
    `Meta status: ${result.status}`,
    result.platform && `Platform: ${result.platform}`,
    result.phoneApp !== undefined && `Business app linked: ${result.phoneApp ? 'Yes' : 'No'}`,
    result.verification && `Number verification: ${result.verification}`,
    `Messaging: ${result.messaging ?? 'Not confirmed'}`,
    `Webhook subscription: ${result.subscribed === null ? 'Not confirmed' : result.subscribed ? 'Active' : 'Missing'}`,
  ]
  return <div role="status" className="space-y-1 text-sm text-ink-2">
    {unpaired && <p className="rounded-xl bg-mist p-3"><strong>Number verified. Phone pairing missing (141000).</strong> {pairingHelp}</p>}
    {result.codes.includes(141010) && <p>Business verification applies to the portfolio that owns this number. Check that portfolio in Meta Security Centre. Phone pairing is a separate step.</p>}
    <details open={!unpaired}>
    <summary className="cursor-pointer font-semibold">Technical details from Meta</summary>
    <p>{details.filter(Boolean).join(' · ')}</p>
    {result.codes.length > 0 && <p>Meta error codes: {result.codes.join(', ')}</p>}
    {result.issues?.map((issue, i) => (
      <p key={`${issue.code}-${i}`} className="break-words pt-1">
        <strong>{issue.code}{issue.severity ? ` · ${issue.severity}` : ''}</strong> {issue.description} {keepApp && issue.code === 141000 ? '' : issue.suggestion}
      </p>
    ))}
    </details>
    {result.codes.includes(131031) && <p>Business account locked. Check Meta Business Support Home for review options.</p>}
    {result.codes.includes(133010) && <p>Meta has not registered the number for messaging.</p>}
  </div>
}

function TeamTab() {
  const toast = useToast()
  const { org, user, demo } = useAuth()
  const { rows } = useTable('team_members')
  const me = rows.find((member) => demo ? member.id === user?.id : member.user_id === user?.id)
  const canManage = me?.role === 'owner' || me?.role === 'admin'
  async function changeMember(member: TeamMember, role?: TeamMember['role']) {
    setBusy(true)
    try {
      if (supabase) await invoke('team-invite', { action: role ? 'set_role' : 'remove', member_id: member.id, role })
      else if (role) await db.update('team_members', member.id, { role })
      else await db.remove('team_members', member.id)
      toast(role ? 'Role updated' : 'Team member removed')
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not update the team', 'error') }
    finally { setBusy(false) }
  }
  const [busy, setBusy] = useState(false)
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>
    setBusy(true)
    try { await inviteTeammate(f.email, f.role as 'agent' | 'admin'); toast(`Invite sent to ${f.email}`); form.reset() }
    catch (x) { toast(x instanceof Error ? x.message : 'Invite failed', 'error') }
    finally { setBusy(false) }
  }
  return (
    <Panel className="p-6">
      <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">Team members</h2><span className="text-sm text-ink-3">{rows.length} of {org?.seats ?? '–'} seats</span></div>
      <ul className="mt-4 divide-y divide-line">
        {rows.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
            <Avatar name={m.name} />
            <div className="min-w-0 flex-1"><div className="font-semibold">{m.name} {m.status === 'invited' && <Badge tone="amber">Invite sent</Badge>}</div><div className="truncate text-sm text-ink-3">{m.email}</div></div>
            <select aria-label={`Role for ${m.name}`} disabled={busy || !canManage || m.id === me?.id || m.role === 'owner'} value={m.role} onChange={(e) => void changeMember(m, e.target.value as TeamMember['role'])} className="field w-auto py-1.5 capitalize">
              {['owner', 'admin', 'agent'].map((r) => <option key={r} value={r} disabled={r === 'owner'}>{r}</option>)}
            </select>
            {canManage && m.id !== me?.id && m.role !== 'owner' && <button disabled={busy} onClick={() => void changeMember(m)} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label={`Remove ${m.name}`}><Trash size={16} /></button>}
          </li>
        ))}
      </ul>
      {canManage && <form onSubmit={invite} className="mt-4 flex flex-wrap gap-2">
        <input name="email" type="email" required placeholder="teammate@business.com" className="field max-w-sm flex-1" />
        <select aria-label="Teammate role" name="role" className="field w-auto"><option value="agent">Agent</option><option value="admin">Admin</option></select>
        <Button disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</Button>
      </form>}
      <p className="mt-3 text-sm text-ink-3">They get an email to set a password. Agents see the inbox and contacts; admins also manage templates, broadcasts, integrations and billing.</p>
    </Panel>
  )
}

function HoursTab() {
  const toast = useToast()
  const { org, updateOrg } = useAuth()
  const [h, setH] = useState(org!.business_hours)
  const [away, setAway] = useState(org?.settings?.away_message ?? '')
  const [rr, setRr] = useState(org?.settings?.round_robin !== false)
  return (
    <Panel className="p-6">
      <h2 className="text-lg font-bold">Business hours</h2>
      <p className="mt-1 text-ink-2">Outside these times the away message goes out and after-hours chatbots run ({h.timezone}).</p>
      <div className="mt-4 flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} type="button" aria-pressed={h.days.includes(i)} onClick={() => setH({ ...h, days: h.days.includes(i) ? h.days.filter((x) => x !== i) : [...h.days, i].sort() })} className={clsx('h-11 w-14 rounded-xl border font-semibold', h.days.includes(i) ? 'border-forest bg-forest text-white' : 'border-line')}>{d}</button>)}</div>
      <div className="mt-4 flex flex-wrap gap-4">
        <label><span className="label">Opens</span><input type="time" className="field" value={h.start} onChange={(e) => setH({ ...h, start: e.target.value })} /></label>
        <label><span className="label">Closes</span><input type="time" className="field" value={h.end} onChange={(e) => setH({ ...h, end: e.target.value })} /></label>
      </div>
      <label className="mt-5 block"><span className="label">Default away message</span><textarea className="field" rows={2} value={away} onChange={(e) => setAway(e.target.value)} /></label>
      <label className="mt-4 flex items-center gap-3"><Toggle label="Round-robin assignment" checked={rr} onChange={setRr} />Assign handed-off chats to the least busy teammate</label>
      <Button className="mt-5" onClick={async () => { try { await updateOrg({ business_hours: h, settings: { ...org!.settings, away_message: away, round_robin: rr } }); toast('Saved') }
        catch { toast('Could not save business hours and preferences', 'error') } }}>Save</Button>
    </Panel>
  )
}

function AiTab() {
  const toast = useToast()
  const { org, updateOrg } = useAuth()
  const { rows } = useTable('knowledge_articles')
  const [on, setOn] = useState(!!org?.settings?.ai_enabled)
  const [instr, setInstr] = useState(org?.settings?.ai_instructions ?? '')
  const [actions, setActions] = useState(org?.settings?.ai_actions !== false)
  const [digest, setDigest] = useState({ enabled: !!org?.settings?.digest?.enabled, phone: org?.settings?.digest?.phone ?? '', hour: org?.settings?.digest?.hour ?? 9 })
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [q, setQ] = useState('')
  const [asking, setAsking] = useState(false)
  const [reply, setReply] = useState<{ text: string; handoff: boolean; error?: string } | null>(null)
  useEffect(() => { if (live()) aiStatus().then(setStatus).catch(() => setStatus({ provider: null, model: null })) }, [])
  async function ask(e: FormEvent) {
    e.preventDefault()
    setAsking(true); setReply(null)
    try { setReply(await aiTestAgent(q)) } catch (x) { toast(x instanceof Error ? x.message : 'AI is not available right now', 'error') } finally { setAsking(false) }
  }
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>
    try {
      await db.insert('knowledge_articles', { title: f.title, body: f.body })
      toast('Added to the knowledge base'); form.reset()
    } catch { toast('Could not add this article. Please try again.', 'error') }
  }
  return (
    <div className="space-y-4">
      <Panel className="p-6">
        <div className="flex items-center justify-between gap-4"><div><h2 className="text-lg font-bold">AI agent</h2><p className="text-ink-2">Answers chats nobody is handling, in the customer's language. It uses only your knowledge base, catalog and booking hours, and hands the chat to your team when unsure.</p></div><Toggle label="AI agent on" checked={on} onChange={setOn} /></div>
        <label className="mt-4 block"><span className="label">How it should talk</span><textarea className="field" rows={2} value={instr} onChange={(e) => setInstr(e.target.value)} placeholder="Be friendly and brief. Reply in Telugu if the customer writes in Telugu." /></label>
        <label className="mt-4 flex items-start gap-3 rounded-xl bg-mist p-3">
          <input type="checkbox" className="mt-1" checked={actions} onChange={(e) => setActions(e.target.checked)} />
          <span><span className="font-semibold">Let the AI agent take actions</span><span className="block text-[15px] text-ink-2">Search your catalog and send product photos and payment links, save customer details, book appointments in your <a href="/app/bookings" className="underline">booking hours</a>, schedule follow-ups and leave notes for your team. Needs OpenAI.</span></span>
        </label>
        <Button className="mt-4" onClick={async () => { try { await updateOrg({ settings: { ...org!.settings, ai_enabled: on, ai_instructions: instr, ai_actions: actions } }); toast(on ? 'AI agent is on' : 'AI agent is off') }
          catch { toast('Could not save AI settings', 'error') } }}>Save</Button>
        {live() && status && (status.provider
          ? <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-2"><span className="h-2 w-2 rounded-full bg-leaf" />Connected to {status.provider === 'openai' ? 'OpenAI' : status.provider === 'gemini' ? 'Google Gemini' : 'Anthropic Claude'} ({status.model}).</p>
          : <p className="mt-3 text-sm text-[#8a5a00]">No AI key yet. Add OPENAI_API_KEY in your Supabase function secrets. Until then, replies come from the closest matching article.</p>)}
      </Panel>
      <Panel className="p-6">
        <div className="flex items-center justify-between gap-4"><div><h2 className="text-lg font-bold">Daily digest on WhatsApp</h2><p className="text-ink-2">Every morning: new contacts, chats waiting, today's bookings, follow-ups that need you and paid orders.</p></div><Toggle label="Daily digest" checked={digest.enabled} onChange={(v) => setDigest((d) => ({ ...d, enabled: v }))} /></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label><span className="label">Send to this WhatsApp number</span><input className="field" value={digest.phone} onChange={(e) => setDigest((d) => ({ ...d, phone: e.target.value }))} placeholder="+91 98765 43210" /></label>
          <label><span className="label">At</span><select className="field" value={digest.hour} onChange={(e) => setDigest((d) => ({ ...d, hour: Number(e.target.value) }))}>{[6, 7, 8, 9, 10, 11, 12, 18, 20, 21].map((h) => <option key={h} value={h}>{h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`}</option>)}</select></label>
        </div>
        <p className="mt-2 text-[13px] text-ink-3">WhatsApp delivers it when that number has messaged your business number in the last 24 hours. Send a quick "hi" from it each day, or read the digest on your dashboard.</p>
        <Button className="mt-4" onClick={async () => { try { await updateOrg({ settings: { ...org!.settings, digest } }); toast(digest.enabled ? 'Daily digest is on' : 'Daily digest is off') }
          catch { toast('Could not save daily digest settings', 'error') } }}>Save digest</Button>
      </Panel>
      <Panel className="p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={18} className="text-leaf" />Try the AI agent</h2>
        <p className="text-ink-2">Ask what a customer might ask. Nothing is sent to anyone.</p>
        <form onSubmit={ask} className="mt-3 flex gap-2">
          <input className="field flex-1" required maxLength={500} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Do you deliver to Kakinada? Is COD available?" aria-label="Customer question" />
          <Button disabled={asking || !q.trim()}>{asking ? 'Thinking…' : 'Ask'}</Button>
        </form>
        {reply && (
          <div className="chat-wall mt-4 rounded-xl p-4">
            {reply.handoff
              ? <div className="mx-auto w-fit max-w-md rounded-full bg-white/80 px-3 py-1 text-center text-[13px] text-ink-2">{reply.error ? `The AI could not answer: ${reply.error}` : 'Not in the knowledge base, so the agent would hand this chat to your team.'}</div>
              : <div className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[15px] shadow-sm"><div className="mb-0.5 text-[12px] font-semibold text-leaf">AI agent</div>{reply.text}</div>}
          </div>
        )}
      </Panel>
      <Panel className="p-6">
        <h2 className="text-lg font-bold">Knowledge base</h2>
        <ul className="mt-3 divide-y divide-line">
          {rows.map((a) => <li key={a.id} className="flex items-start gap-3 py-3"><div className="flex-1"><div className="font-semibold">{a.title}</div><p className="text-ink-2">{a.body}</p></div><button onClick={() => db.remove('knowledge_articles', a.id).catch(() => toast('Could not remove this article', 'error'))} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label={`Delete ${a.title}`}><Trash size={16} /></button></li>)}
          {!rows.length && <li className="py-3 text-ink-3">Add your delivery, payment, returns and product details.</li>}
        </ul>
        <form onSubmit={add} className="mt-4 space-y-2">
          <input name="title" required placeholder="Topic, for example Delivery times" className="field" />
          <textarea name="body" required rows={3} placeholder="What the AI should know" className="field" />
          <Button variant="outline"><Plus size={16} />Add article</Button>
        </form>
      </Panel>
    </div>
  )
}

function RepliesTab() {
  const toast = useToast()
  const { rows } = useTable('quick_replies')
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>
    try {
      await db.insert('quick_replies', { shortcut: '/' + f.shortcut.replace(/^\//, '').toLowerCase(), text: f.text })
      toast('Saved reply added'); form.reset()
    } catch { toast('Could not add the saved reply. Check that the shortcut is unique.', 'error') }
  }
  return (
    <Panel className="p-6">
      <h2 className="text-lg font-bold">Saved replies</h2>
      <p className="mt-1 text-ink-2">Type the shortcut in the inbox reply box to insert the text.</p>
      <ul className="mt-4 divide-y divide-line">
        {rows.map((r) => <li key={r.id} className="flex items-start gap-3 py-3"><code className="rounded bg-mist px-2 py-0.5 font-semibold">{r.shortcut}</code><p className="flex-1 text-ink-2">{r.text}</p><button onClick={() => db.remove('quick_replies', r.id).catch(() => toast('Could not remove the saved reply', 'error'))} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label={`Delete ${r.shortcut}`}><Trash size={16} /></button></li>)}
      </ul>
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[160px_1fr_auto]">
        <input name="shortcut" required placeholder="/shortcut" className="field" />
        <input name="text" required placeholder="Reply text" className="field" />
        <Button>Add</Button>
      </form>
    </Panel>
  )
}

function BillingTab() {
  const toast = useToast()
  const { org, user, updateOrg } = useAuth()
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('yearly')
  const [busy, setBusy] = useState('')
  const { data, live: isLive, error: feeError } = useAnalytics(30)
  const fees = isLive ? data?.fees ?? {} : { marketing: 3460, utility: 214, authentication: 58 }
  const current = PLANS.find((p) => p.id === org?.plan)
  const [usage, setUsage] = useState<PlanUsage | null>(null)
  useEffect(() => { planUsage().then(setUsage).catch(() => setUsage(null)) }, [org?.plan])
  async function buy(planId: string) {
    setBusy(planId)
    try {
      const ok = await buyPlan(planId, billing, { name: user?.name ?? '', email: user?.email ?? '' })
      if (ok) {
        if (!isLive) await updateOrg({ plan: planId as 'growth', seats: parseInt(PLANS.find((p) => p.id === planId)!.seats), trial_ends_at: null })
        else window.location.reload()
        toast('Payment received. Your plan is active.')
      }
    } catch (e) { toast(e instanceof Error ? e.message : 'Payment failed', 'error') }
    finally { setBusy('') }
  }
  return (
    <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
      {usage?.limits && (
        <Panel className="p-6 md:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-bold">Usage this month</h2>{!usage.active && <span className="rounded-full bg-[#fde4e4] px-3 py-1 text-sm font-semibold text-[#a32020]">Plan not active: messages are paused</span>}</div>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[['AI replies', usage.ai_replies, usage.limits.ai_replies], ['Chatbot flows', usage.flows, usage.limits.flows], ['Integrations', usage.integrations, usage.limits.integrations], ['Team members', usage.seats, usage.seat_limit]].map(([label, used, limit]) => {
              const pctUsed = limit ? Math.min(100, Math.round((Number(used) / Number(limit)) * 100)) : 0
              return (
                <div key={String(label)}>
                  <div className="flex justify-between text-[15px]"><span className="text-ink-2">{label}</span><span className="font-semibold tabular-nums">{Number(used).toLocaleString('en-IN')}{limit != null ? ` / ${Number(limit).toLocaleString('en-IN')}` : ''}</span></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-mist" role="progressbar" aria-label={`${label} used`} aria-valuenow={pctUsed} aria-valuemin={0} aria-valuemax={100}><div className={clsx('h-full rounded-full', pctUsed >= 90 ? 'bg-rose' : pctUsed >= 70 ? 'bg-marigold' : 'bg-leaf')} style={{ width: limit == null ? '100%' : `${pctUsed}%`, opacity: limit == null ? 0.25 : 1 }} /></div>
                  <div className="mt-1 text-[12px] text-ink-3">{limit == null ? 'Unlimited on your plan' : pctUsed >= 90 ? 'Almost used up: upgrade for more' : label === 'AI replies' ? 'Resets on the 1st' : 'Included in your plan'}</div>
                </div>
              )
            })}
          </div>
        </Panel>
      )}
      <Panel className="p-6">
        <h2 className="text-lg font-bold">Your plan</h2>
        <p className="mt-2 text-2xl font-extrabold">{org?.plan === 'trial' ? 'Free trial' : current?.name}</p>
        {org?.trial_ends_at && org.plan === 'trial' && <p className="text-ink-2">Ends on {new Date(org.trial_ends_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}</p>}
        {org?.paid_until && <p className="text-ink-2">Paid until {new Date(org.paid_until).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
        <Tabs className="mt-4" value={billing} onChange={setBilling} items={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly, 2 months free' }]} />
        <div className="mt-4 space-y-2">
          {PLANS.slice(0, 3).map((p) => (
            <div key={p.id} className={clsx('flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3', org?.plan === p.id ? 'border-forest bg-bubble/40' : 'border-line')}>
              <span><b>{p.name}</b><span className="block text-sm text-ink-3">{p.seats}</span></span>
              <span className="ml-auto font-semibold tabular-nums">{inr(billing === 'monthly' ? p.monthly.INR! : p.yearly.INR!)}<span className="text-sm font-normal text-ink-3">/{billing === 'monthly' ? 'mo' : 'yr'}</span></span>
              <Button size="sm" variant={org?.plan === p.id ? 'outline' : 'primary'} disabled={!!busy || checkoutClosed} onClick={() => buy(p.id)}>{busy === p.id ? 'Opening…' : org?.plan === p.id ? 'Renew' : 'Choose'}</Button>
            </div>
          ))}
        </div>
        {checkoutClosed && <p className="mt-3 rounded-xl bg-black/[.05] px-3 py-2 text-sm">{TRIAL_NOTE}</p>}
        <p className="mt-3 text-sm text-ink-3">Payments are processed by Razorpay (UPI, cards, net banking). Prices are the full amounts; no GST is added.</p>
      </Panel>
      <Panel className="p-6">
        <h2 className="text-lg font-bold">Meta fees this month</h2>
        <p className="mt-1 text-ink-2">Meta bills these to the card on your WhatsApp account. ConvoWins adds nothing on top.</p>
        {isLive && !data ? <p className="mt-3" role="status">{feeError ? 'Fee data is unavailable.' : 'Loading fees…'}</p> : <>
        <p className="mt-3 text-4xl font-extrabold tabular-nums">{inr(feeTotal(fees), { decimals: 2 })}</p>
        <dl className="mt-4 space-y-2 text-[15px]">
          {Object.entries(fees).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="capitalize text-ink-2">{k}</dt><dd className="tabular-nums">{inr(Number(v), { decimals: 2 })}</dd></div>)}
          {!Object.keys(fees).length && <p className="text-ink-3">No billable messages yet this month.</p>}
        </dl>
        </>}
        {!isLive && <p className="mt-3 text-sm text-ink-3">Sample data</p>}
      </Panel>
    </div>
  )
}
