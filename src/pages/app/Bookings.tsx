import { Bot, CalendarDays, CalendarPlus, Check, Clock, MessageSquare, Plus, Settings2, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Tabs, Toggle, useToast } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { db, useTable } from '../../lib/store'
import { bookingSettings, dayBounds, daySlots, humanTime, localDay, type BookingSettings } from '../../lib/slots'
import type { Appointment, Contact, Followup } from '../../lib/types'

type Tab = 'bookings' | 'followups' | 'settings'
const STATUS: Record<Appointment['status'], { label: string; tone: 'green' | 'blue' | 'amber' | 'red' | 'grey' }> = {
  requested: { label: 'To confirm', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'green' },
  completed: { label: 'Completed', tone: 'blue' },
  cancelled: { label: 'Cancelled', tone: 'grey' },
  no_show: { label: 'Missed', tone: 'red' },
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function Bookings() {
  const { org } = useAuth()
  const booking = bookingSettings(org?.settings?.booking)
  const [tab, setTab] = useState<Tab>('bookings')
  const [newBooking, setNewBooking] = useState(false)
  const [newFollowup, setNewFollowup] = useState(false)
  const { rows: followups } = useTable('followups')
  const needYou = followups.filter((f) => f.status === 'due').length
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader
        title="Bookings and follow-ups"
        sub="Appointments your AI agent or team booked on WhatsApp, and the follow-ups waiting to go out."
        actions={tab === 'followups'
          ? <Button onClick={() => setNewFollowup(true)}><Plus size={16} />New follow-up</Button>
          : <Button onClick={() => setNewBooking(true)}><CalendarPlus size={16} />New booking</Button>}
      />
      <Tabs className="mb-5" value={tab} onChange={setTab} items={[
        { value: 'bookings', label: 'Bookings' },
        { value: 'followups', label: needYou ? `Follow-ups (${needYou} need you)` : 'Follow-ups' },
        { value: 'settings', label: 'Booking hours' },
      ]} />
      {tab === 'bookings' && <BookingList enabled={booking.enabled} tz={booking.timezone} onSettings={() => setTab('settings')} />}
      {tab === 'followups' && <FollowupList rows={followups} />}
      {tab === 'settings' && <BookingSettingsForm />}
      {newBooking && <NewBooking onClose={() => setNewBooking(false)} />}
      {newFollowup && <NewFollowup onClose={() => setNewFollowup(false)} />}
    </div>
  )
}

function useContacts() {
  const { rows } = useTable('contacts')
  return useMemo(() => new Map(rows.map((c) => [c.id, c])), [rows])
}

function BookingList({ enabled, tz, onSettings }: { enabled: boolean; tz: string; onSettings: () => void }) {
  const toast = useToast()
  const { rows } = useTable('appointments')
  const contacts = useContacts()
  const [view, setView] = useState<'upcoming' | 'confirm' | 'past'>('upcoming')
  const now = Date.now()
  const list = rows
    .filter((a) => view === 'confirm' ? a.status === 'requested' : view === 'past' ? new Date(a.ends_at).getTime() < now || ['cancelled', 'completed', 'no_show'].includes(a.status) : new Date(a.ends_at).getTime() >= now && ['requested', 'confirmed'].includes(a.status))
    .sort((a, b) => (view === 'past' ? -1 : 1) * (new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()))
  const groups = new Map<string, Appointment[]>()
  for (const a of list) { const d = localDay(tz, new Date(a.starts_at)); groups.set(d, [...(groups.get(d) ?? []), a]) }
  async function set(a: Appointment, status: Appointment['status']) {
    await db.update('appointments', a.id, { status })
    toast(status === 'confirmed' ? 'Booking confirmed' : status === 'cancelled' ? 'Booking cancelled' : 'Booking updated')
  }
  const toConfirm = rows.filter((a) => a.status === 'requested').length
  return (
    <>
      {!enabled && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#f2d28b] bg-[#fdf6e3] px-4 py-3 text-[15px]">
          <Bot size={18} className="text-[#8a5a00]" />
          <span className="flex-1">Your AI agent can't book yet. Set your booking hours and turn bookings on.</span>
          <Button size="sm" variant="outline" onClick={onSettings}>Set booking hours</Button>
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {([['upcoming', 'Upcoming'], ['confirm', `To confirm${toConfirm ? ` (${toConfirm})` : ''}`], ['past', 'Past and cancelled']] as const).map(([v, l]) => (
          <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${view === v ? 'border-forest bg-forest text-white' : 'border-line bg-white'}`}>{l}</button>
        ))}
      </div>
      {!list.length && <Panel><EmptyState icon={<CalendarDays size={22} />} title={view === 'confirm' ? 'Nothing to confirm' : 'No bookings here yet'} body="When a customer books on WhatsApp, or you add a booking, it shows up here." /></Panel>}
      <div className="space-y-5">
        {[...groups].map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-2 text-[15px] font-bold text-ink-2">{day === localDay(tz) ? 'Today' : humanTime(tz, items[0].starts_at).date}</h2>
            <Panel className="divide-y divide-line">
              {items.map((a) => {
                const c = a.contact_id ? contacts.get(a.contact_id) : undefined
                const t = humanTime(tz, a.starts_at)
                return (
                  <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <div className="w-20 shrink-0 font-bold tabular-nums">{t.time}</div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{c?.name ?? 'Unknown customer'}{a.service && <span className="font-normal text-ink-2"> · {a.service}</span>}</div>
                      <div className="text-sm text-ink-3">{c?.phone}{a.notes ? ` · ${a.notes}` : ''}</div>
                    </div>
                    {a.source === 'ai' && <Badge tone="blue"><Bot size={12} className="mr-1 inline" />Booked by AI</Badge>}
                    <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
                    <div className="flex flex-wrap gap-2">
                      {a.conversation_id && <Link to={`/app/inbox/${a.conversation_id}`} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Open chat" title="Open chat"><MessageSquare size={18} /></Link>}
                      {a.status === 'requested' && <Button size="sm" onClick={() => set(a, 'confirmed')}><Check size={15} />Confirm</Button>}
                      {a.status === 'confirmed' && new Date(a.starts_at).getTime() < now && <>
                        <Button size="sm" variant="outline" onClick={() => set(a, 'completed')}>Completed</Button>
                        <Button size="sm" variant="ghost" onClick={() => set(a, 'no_show')}>Missed</Button>
                      </>}
                      {['requested', 'confirmed'].includes(a.status) && <Button size="sm" variant="ghost" className="text-rose" onClick={() => set(a, 'cancelled')}><X size={15} />Cancel</Button>}
                    </div>
                  </div>
                )
              })}
            </Panel>
          </section>
        ))}
      </div>
      <p className="mt-5 text-sm text-ink-3">Customers get a WhatsApp message when a booking is confirmed or cancelled, and a reminder before it, if you turn those on in <Link to="/app/automations" className="underline">Auto follow-ups</Link>.</p>
    </>
  )
}

function ContactSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { rows } = useTable('contacts')
  const [q, setQ] = useState('')
  const list = rows.filter((c: Contact) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0, 50)
  return (
    <div className="grid gap-2">
      <input className="field" placeholder="Search customers by name or number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
      <select className="field" required value={value} onChange={(e) => onChange(e.target.value)} aria-label="Customer">
        <option value="">Choose a customer</option>
        {list.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}
      </select>
    </div>
  )
}

function NewBooking({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const { org } = useAuth()
  const s = bookingSettings(org?.settings?.booking)
  const { rows } = useTable('appointments')
  const { rows: convos } = useTable('conversations')
  const [contact, setContact] = useState('')
  const [date, setDate] = useState(localDay(s.timezone))
  const [slot, setSlot] = useState('')
  const [service, setService] = useState(s.services[0] ?? '')
  const [notes, setNotes] = useState('')
  const [confirm, setConfirm] = useState(true)
  const { from, to } = dayBounds(s.timezone, date)
  const booked = new Set(rows.filter((a) => ['requested', 'confirmed'].includes(a.status)).map((a) => new Date(a.starts_at).getTime()).filter((t) => t >= from && t < to))
  const { slots, note } = daySlots({ ...s, min_notice_hours: 0 }, date, booked)
  async function save(e: FormEvent) {
    e.preventDefault()
    const pick = slots.find((x) => x.starts_at === slot)
    if (!contact || !pick) { toast('Choose a customer and a time', 'error'); return }
    const convo = convos.filter((c) => c.contact_id === contact).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))[0]
    try {
      await db.insert('appointments', { contact_id: contact, conversation_id: convo?.id ?? null, starts_at: pick.starts_at, ends_at: pick.ends_at, status: confirm ? 'confirmed' : 'requested', service, notes, source: 'team' })
      toast('Booking added'); onClose()
    } catch (err) { toast(err instanceof Error && /duplicate|unique/i.test(err.message) ? 'That time was just taken. Pick another.' : 'Could not save the booking', 'error') }
  }
  return (
    <Modal open onClose={onClose} title="New booking" wide>
      <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><span className="label">Customer</span><ContactSelect value={contact} onChange={setContact} /></div>
        <label><span className="label">Date</span><input type="date" className="field" value={date} onChange={(e) => { setDate(e.target.value); setSlot('') }} required /></label>
        <label><span className="label">Service</span>
          {s.services.length ? <select className="field" value={service} onChange={(e) => setService(e.target.value)}>{s.services.map((x) => <option key={x}>{x}</option>)}</select>
            : <input className="field" value={service} onChange={(e) => setService(e.target.value)} placeholder="e.g. Store visit" />}
        </label>
        <fieldset className="md:col-span-2">
          <legend className="label">Time</legend>
          {slots.length ? <div className="flex flex-wrap gap-2">{slots.map((x) => (
            <button type="button" key={x.starts_at} onClick={() => setSlot(x.starts_at)} aria-pressed={slot === x.starts_at} className={`rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums ${slot === x.starts_at ? 'border-forest bg-forest text-white' : 'border-line bg-white'}`}>{x.label}</button>
          ))}</div> : <p className="text-ink-3">{note}</p>}
        </fieldset>
        <label className="md:col-span-2"><span className="label">Notes (optional)</span><input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />Mark as confirmed</label>
        <div className="flex justify-end md:col-span-2"><Button disabled={!slot || !contact}>Add booking</Button></div>
      </form>
    </Modal>
  )
}

function FollowupList({ rows }: { rows: Followup[] }) {
  const toast = useToast()
  const contacts = useContacts()
  const order: Followup['status'][] = ['due', 'failed', 'pending', 'sent', 'done', 'cancelled']
  const sorted = [...rows].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.due_at.localeCompare(b.due_at))
  const label: Record<Followup['status'], [string, 'green' | 'blue' | 'amber' | 'red' | 'grey']> = {
    due: ['Needs you', 'amber'], failed: ['Failed', 'red'], pending: ['Scheduled', 'blue'], sent: ['Sent', 'green'], done: ['Done', 'grey'], cancelled: ['Cancelled', 'grey'],
  }
  if (!rows.length) return <Panel><EmptyState icon={<Clock size={22} />} title="No follow-ups yet" body="Your AI agent schedules one when a customer asks to be contacted later. You can add your own too." /></Panel>
  return (
    <Panel className="divide-y divide-line">
      {sorted.map((f) => {
        const c = contacts.get(f.contact_id)
        return (
          <div key={f.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c?.name ?? 'Customer'}</span><Badge tone={label[f.status][1]}>{label[f.status][0]}</Badge>{f.source === 'ai' && <Badge tone="blue"><Bot size={12} className="mr-1 inline" />From AI</Badge>}</div>
              <div className="mt-1 text-[15px]">{f.message || f.note}</div>
              <div className="mt-1 text-sm text-ink-3">{f.status === 'sent' && f.sent_at ? `Sent ${new Date(f.sent_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : `Due ${new Date(f.due_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}{f.note && f.message ? ` · ${f.note}` : ''}{f.created_by ? ` · by ${f.created_by}` : ''}</div>
              {f.last_error && ['due', 'failed'].includes(f.status) && <div className="mt-1 text-sm text-[#8a5a00]">{f.last_error}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              {f.conversation_id && <Link to={`/app/inbox/${f.conversation_id}`} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Open chat" title="Open chat"><MessageSquare size={18} /></Link>}
              {['due', 'failed'].includes(f.status) && <Button size="sm" variant="outline" onClick={async () => { await db.update('followups', f.id, { status: 'done' }); toast('Marked as done') }}><Check size={15} />Done</Button>}
              {f.status === 'pending' && <Button size="sm" variant="ghost" className="text-rose" onClick={async () => { await db.update('followups', f.id, { status: 'cancelled' }); toast('Follow-up cancelled') }}>Cancel</Button>}
            </div>
          </div>
        )
      })}
    </Panel>
  )
}

export function NewFollowup({ onClose, contactId, conversationId }: { onClose: () => void; contactId?: string; conversationId?: string }) {
  const toast = useToast()
  const { user } = useAuth()
  const [contact, setContact] = useState(contactId ?? '')
  const tomorrow = new Date(Date.now() + 864e5); tomorrow.setHours(10, 0, 0, 0)
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    if (!contact) { toast('Choose a customer', 'error'); return }
    await db.insert('followups', { contact_id: contact, conversation_id: conversationId ?? null, due_at: new Date(f.due).toISOString(), message: f.message.trim(), note: f.note.trim(), status: 'pending', source: 'team', created_by: user?.name ?? 'Team' })
    toast('Follow-up scheduled'); onClose()
  }
  return (
    <Modal open onClose={onClose} title="Schedule a follow-up">
      <form onSubmit={save} className="grid gap-4">
        {!contactId && <div><span className="label">Customer</span><ContactSelect value={contact} onChange={setContact} /></div>}
        <label><span className="label">When</span><input type="datetime-local" name="due" required defaultValue={local(tomorrow)} className="field" /></label>
        <label><span className="label">Message to send</span><textarea name="message" rows={3} className="field" placeholder="Hi {{first_name}}, just checking in…" /></label>
        <p className="-mt-2 text-[13px] text-ink-3">It sends on its own if the customer wrote to you in the 24 hours before. Otherwise it lands in Follow-ups as a task for you. Leave the message empty for a reminder to yourself.</p>
        <label><span className="label">Note for the team (optional)</span><input name="note" className="field" /></label>
        <div className="flex justify-end"><Button>Schedule follow-up</Button></div>
      </form>
    </Modal>
  )
}

function BookingSettingsForm() {
  const toast = useToast()
  const { org, updateOrg } = useAuth()
  const [s, setS] = useState<Required<BookingSettings>>(bookingSettings(org?.settings?.booking))
  const set = <K extends keyof BookingSettings>(k: K, v: Required<BookingSettings>[K]) => setS((x) => ({ ...x, [k]: v }))
  const preview = daySlots({ ...s, min_notice_hours: 0 }, nextOpenDay(s), new Set())
  async function save() {
    if (s.start >= s.end) { toast('The day must end after it starts', 'error'); return }
    await updateOrg({ settings: { ...org!.settings, booking: s } })
    toast(s.enabled ? 'Bookings are on. Your AI agent can now book.' : 'Booking hours saved')
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <Panel className="p-6">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Booking hours</h2><Toggle label="Let customers book on WhatsApp" checked={s.enabled} onChange={(v) => set('enabled', v)} /></div>
        <fieldset className="mt-5"><legend className="label">Open on</legend>
          <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
            <button type="button" key={d} aria-pressed={s.days.includes(i)} onClick={() => set('days', s.days.includes(i) ? s.days.filter((x) => x !== i) : [...s.days, i].sort())} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${s.days.includes(i) ? 'border-forest bg-forest text-white' : 'border-line bg-white'}`}>{d}</button>
          ))}</div>
        </fieldset>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label><span className="label">First appointment</span><input type="time" className="field" value={s.start} onChange={(e) => set('start', e.target.value)} /></label>
          <label><span className="label">Last appointment ends by</span><input type="time" className="field" value={s.end} onChange={(e) => set('end', e.target.value)} /></label>
          <label><span className="label">Each appointment</span><select className="field" value={s.slot_minutes} onChange={(e) => set('slot_minutes', Number(e.target.value))}>{[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? 's' : ''}`}</option>)}</select></label>
          <label><span className="label">Book at least (hours ahead)</span><input type="number" min={0} max={168} className="field" value={s.min_notice_hours} onChange={(e) => set('min_notice_hours', Number(e.target.value))} /></label>
          <label><span className="label">Book up to (days ahead)</span><input type="number" min={1} max={180} className="field" value={s.max_days_ahead} onChange={(e) => set('max_days_ahead', Number(e.target.value))} /></label>
          <label><span className="label">Time zone</span><select className="field" value={s.timezone} onChange={(e) => set('timezone', e.target.value)}>{['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'].map((z) => <option key={z}>{z}</option>)}</select></label>
        </div>
        <label className="mt-4 block"><span className="label">Services (comma separated, optional)</span><input className="field" value={s.services.join(', ')} onChange={(e) => set('services', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} placeholder="Consultation, Store visit, Video call" /></label>
        <label className="mt-4 flex items-center gap-2"><input type="checkbox" checked={s.auto_confirm} onChange={(e) => set('auto_confirm', e.target.checked)} />Confirm bookings automatically (otherwise your team confirms each one)</label>
        <Button className="mt-5" onClick={save}><Settings2 size={16} />Save booking hours</Button>
      </Panel>
      <Panel className="p-6">
        <h2 className="text-lg font-bold">What customers will be offered</h2>
        <p className="mt-1 text-ink-2">On {humanTime(s.timezone, new Date(dayBounds(s.timezone, nextOpenDay(s)).from + 12 * 36e5).toISOString()).date}:</p>
        <div className="mt-3 flex flex-wrap gap-2">{preview.slots.map((x) => <span key={x.starts_at} className="rounded-full bg-mist px-3 py-1 text-sm font-semibold tabular-nums">{x.label}</span>)}</div>
        {!preview.slots.length && <p className="mt-3 text-ink-3">{preview.note}</p>}
        <p className="mt-4 text-sm text-ink-3">The AI agent offers only free times like these, never double-books, and asks the customer to pick one.</p>
      </Panel>
    </div>
  )
}

function nextOpenDay(s: Required<BookingSettings>): string {
  for (let i = 1; i <= 8; i++) {
    const d = localDay(s.timezone, new Date(Date.now() + i * 864e5))
    const [y, m, dd] = d.split('-').map(Number)
    if (s.days.includes(new Date(Date.UTC(y, m - 1, dd)).getUTCDay())) return d
  }
  return localDay(s.timezone, new Date(Date.now() + 864e5))
}
