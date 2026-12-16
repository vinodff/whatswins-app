import clsx from 'clsx'
import { AlarmClock, ArrowLeft, Bot, ClipboardList, FileIcon, Info, CheckCheck, Clock, FileText, Camera, Lock, MessageCircle, Paperclip, Search, Send, ShoppingBag, Sparkles, StickyNote, Tag, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { clock, fillVars, inr, timeAgo } from '../../lib/format'
import { useAuth } from '../../lib/auth'
import { db, sendMessage, useTable } from '../../lib/store'
import { aiRewrite, aiSuggestReply, createPaymentLink, mediaUrl, sendForm, sendImageLink, sendMedia, type RewriteHow } from '../../lib/actions'
import { NewFollowup } from './Bookings'
import type { Contact, Conversation, Message, Stage, Template } from '../../lib/types'
import { Avatar, Badge, Button, Modal, Ticks, Toggle, useToast } from '../../components/ui'
import { GuidePanel, GuideToggle } from '../../components/app/Guide'

type Folder = 'all' | 'unread' | 'mine' | 'unassigned'
const STAGES: Stage[] = ['new', 'contacted', 'qualified', 'won', 'lost']

export default function Inbox() {
  const { id } = useParams()
  const { user, demo } = useAuth()
  const navigate = useNavigate()
  const { rows: convos } = useTable('conversations')
  const { rows: contacts } = useTable('contacts')
  const { rows: team } = useTable('team_members')
  const [status, setStatus] = useState<Conversation['status']>('open')
  const [folder, setFolder] = useState<Folder>('all')
  const [q, setQ] = useState('')
  const byId = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts])

  const myMemberId = demo ? user?.id : team.find((member) => member.user_id === user?.id && member.status === 'active')?.id
  const list = convos
    .filter((c) => c.status === status)
    .filter((c) => folder === 'all' || (folder === 'unread' && c.unread_count > 0) || (folder === 'mine' && !!myMemberId && c.assignee_id === myMemberId) || (folder === 'unassigned' && !c.assignee_id))
    .filter((c) => { const ct = byId.get(c.contact_id); return !q || `${ct?.name} ${ct?.phone} ${c.last_message}`.toLowerCase().includes(q.toLowerCase()) })
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))

  const active = convos.find((c) => c.id === id)
  const counts = { open: convos.filter((c) => c.status === 'open').length, pending: convos.filter((c) => c.status === 'pending').length, resolved: convos.filter((c) => c.status === 'resolved').length }

  return (
    <div className="relative grid h-[calc(100vh-56px-37px)] bg-white lg:h-[calc(100vh-37px)] lg:grid-cols-[320px_1fr] 2xl:grid-cols-[340px_1fr_320px]">
      <GuidePanel floating />
      {/* list */}
      <div className={clsx('flex min-h-0 flex-col border-r border-line', active && 'hidden lg:flex')}>
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[34px] font-[820] uppercase leading-none [font-stretch:62%]">Inbox</h1>
            <span className="ml-auto text-sm text-ink-3">{list.length} chats</span>
            <GuideToggle compact />
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-full bg-[#e6e6df] p-1 text-sm">
            {(['open', 'pending', 'resolved'] as const).map((s) => (
              <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s} className={clsx('rounded-full py-1.5 font-semibold capitalize transition-colors duration-200', status === s ? 'bg-black text-white' : 'text-ink-2 hover:bg-white')}>{s} {counts[s]}</button>
            ))}
          </div>
          <label className="relative block">
            <span className="sr-only">Search chats</span>
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, number or message" className="field py-2 pl-9" />
          </label>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {([['all', 'All'], ['unread', 'Unread'], ['mine', 'Mine'], ['unassigned', 'Unassigned']] as [Folder, string][]).map(([f, l]) => (
              <button key={f} onClick={() => setFolder(f)} aria-pressed={folder === f} className={clsx('shrink-0 rounded-full border px-3 py-1 text-sm font-medium', folder === f ? 'border-black bg-black text-white' : 'border-line text-ink-2 hover:border-black')}>{l}</button>
            ))}
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {list.map((c) => {
            const ct = byId.get(c.contact_id)
            const assignee = team.find((t) => t.id === c.assignee_id)
            return (
              <li key={c.id}>
                <button onClick={() => { navigate(`/app/inbox/${c.id}`); if (c.unread_count) db.update('conversations', c.id, { unread_count: 0 }) }}
                  className={clsx('flex w-full gap-3 border-b border-line px-4 py-3 text-left hover:bg-mist', c.id === id && 'bg-bubble/50')}>
                  <span className="relative">
                    <Avatar name={ct?.name ?? '?'} size={42} />
                    <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-white">{c.channel === 'instagram' ? <Camera size={13} className="text-[#c2185b]" /> : <MessageCircle size={13} className="text-leaf" />}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2"><b className="truncate">{ct?.name ?? 'Unknown'}</b><span className="shrink-0 text-[13px] text-ink-3">{timeAgo(c.last_message_at)}</span></span>
                    <span className="block truncate text-[15px] text-ink-2">{c.last_message}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3">
                      {c.bot_active && <span className="flex items-center gap-1"><Bot size={13} />Bot</span>}
                      <span>{assignee ? assignee.name : 'Unassigned'}</span>
                      {c.labels.slice(0, 2).map((l) => <span key={l} className="rounded bg-mist px-1.5">{l}</span>)}
                    </span>
                  </span>
                  {c.unread_count > 0 && <span className="mt-1 grid h-5 min-w-5 place-items-center self-start rounded-full bg-leaf px-1.5 text-[12px] font-bold text-white">{c.unread_count}</span>}
                </button>
              </li>
            )
          })}
          {!list.length && <li className="p-8 text-center text-ink-3">No {status} chats here.</li>}
        </ul>
      </div>

      {/* thread */}
      {active ? <Thread key={active.id} convo={active} contact={byId.get(active.contact_id)} /> : (
        <div className="hidden place-items-center bg-mist lg:grid">
          <div className="max-w-xs text-center">
            <CheckCheck size={40} className="mx-auto text-tick" />
            <h2 className="mt-3 text-xl font-bold">Pick a chat to reply</h2>
            <p className="mt-1 text-ink-2">Messages from WhatsApp and Instagram land here. Type / in the reply box for saved replies.</p>
          </div>
        </div>
      )}

      {/* contact panel */}
      <div className="hidden min-h-0 overflow-y-auto border-l border-line 2xl:block">
        {active && byId.get(active.contact_id) ? <ContactPanel key={active.contact_id} contact={byId.get(active.contact_id)!} /> : <div className="p-6 text-ink-3">Contact details show here.</div>}
      </div>
    </div>
  )
}

const AI_REWRITES: [RewriteHow, string][] = [
  ['polish', 'Fix spelling and grammar'], ['shorter', 'Make it shorter'], ['friendlier', 'Make it friendlier'], ['formal', 'Make it more formal'],
  ['translate:en', 'Translate to English'], ['translate:hi', 'Translate to Hindi'], ['translate:te', 'Translate to Telugu'], ['translate:ta', 'Translate to Tamil'],
]

function FailureReason({ message }: { message: Message }) {
  const errors = message.meta?.errors
  const reason = Array.isArray(errors) ? errors[0] : null
  if (!reason) return null
  const title = typeof reason.title === 'string' ? reason.title : 'Delivery failed'
  const code = typeof reason.code === 'number' ? reason.code : null
  return (
    <p className="mt-1 break-words text-sm font-semibold text-[#922020]">
      {title}{code ? ` (${code})` : ''}
      {code === 131031 && ' · Check the account in Meta Business Support before sending again.'}
    </p>
  )
}

function Thread({ convo, contact }: { convo: Conversation; contact?: Contact }) {
  const toast = useToast()
  const { rows: messages } = useTable('messages', { column: 'conversation_id', value: convo.id })
  const { rows: team } = useTable('team_members')
  const { rows: quick } = useTable('quick_replies')
  const [text, setText] = useState('')
  const [note, setNote] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [info, setInfo] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [followOpen, setFollowOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [productOpen, setProductOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length, convo.id])

  const windowOpen = !!convo.window_expires_at && new Date(convo.window_expires_at).getTime() > Date.now()
  const hoursLeft = convo.window_expires_at ? Math.max(0, Math.round((new Date(convo.window_expires_at).getTime() - Date.now()) / 36e5)) : 0
  const slash = text.startsWith('/') ? quick.filter((q) => q.shortcut.startsWith(text.split(' ')[0])) : []

  async function runAi(job: () => Promise<string>) {
    setAiOpen(false); setAiBusy(true)
    try { setText(await job()) } catch (e) { toast(e instanceof Error ? e.message : 'AI is not available right now', 'error') } finally { setAiBusy(false) }
  }

  async function send() {
    const body = text.trim()
    if (!body) return
    setText('')
    try { await sendMessage(convo.id, body, { type: note ? 'note' : 'text' }) }
    catch (e) { toast(e instanceof Error ? e.message : 'Message not sent', 'error'); setText((draft) => draft || body) }
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Link to="/app/inbox" className="rounded-full p-1.5 lg:hidden" aria-label="Back to chats"><ArrowLeft size={20} /></Link>
        <Avatar name={contact?.name ?? '?'} size={38} />
        <button onClick={() => setInfo(true)} className="min-w-0 flex-1 text-left leading-tight 2xl:pointer-events-none" title="Contact details">
          <div className="truncate font-bold">{contact?.name}</div>
          <div className="truncate whitespace-nowrap text-[13px] text-ink-3">{contact?.phone}</div>
        </button>
        <button onClick={() => setInfo(true)} className="rounded-full p-2 text-ink-3 hover:bg-mist 2xl:hidden" aria-label="Contact details"><Info size={18} /></button>
        <button onClick={() => setFollowOpen(true)} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Schedule a follow-up" title="Schedule a follow-up"><AlarmClock size={18} /></button>
        <label className={clsx('flex items-center gap-2 rounded-full py-1 pl-2.5 pr-1 text-sm font-semibold transition-colors', convo.bot_active ? 'bg-lime text-black' : 'bg-mist text-ink-2')} title={convo.bot_active ? 'The AI agent is answering this chat. Switch off to reply yourself.' : 'You are replying. Switch on to let the AI agent answer this chat.'}><Bot size={16} />{convo.bot_active ? 'AI replying' : 'AI off'}<Toggle label="Chatbot and AI agent on for this chat" checked={convo.bot_active} onChange={(v) => db.update('conversations', convo.id, { bot_active: v })} /></label>
        <select aria-label="Assign to" value={convo.assignee_id ?? ''} onChange={(e) => { db.update('conversations', convo.id, { assignee_id: e.target.value || null }); toast(e.target.value ? `Assigned to ${team.find((t) => t.id === e.target.value)?.name}` : 'Unassigned') }} className="field w-auto py-1.5 text-sm">
          <option value="">Unassigned</option>
          {team.filter((t) => t.status === 'active').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {convo.status !== 'resolved'
          ? <Button size="sm" variant="dark" onClick={() => { db.update('conversations', convo.id, { status: 'resolved' }); toast('Chat resolved') }}>Resolve</Button>
          : <Button size="sm" variant="outline" onClick={() => db.update('conversations', convo.id, { status: 'open' })}>Reopen</Button>}
      </div>

      <div className="chat-wall flex-1 space-y-2 overflow-y-auto px-4 py-4 sm:px-8">
        {convo.bot_active && <div className="mx-auto w-fit rounded-full bg-white/80 px-3 py-1 text-[13px] text-ink-2"><Bot size={13} className="mr-1 inline" />A chatbot is handling this chat. Your reply stops it.</div>}
        {messages.map((m) => {
          if (m.type === 'system') return <div key={m.id} className="mx-auto w-fit max-w-md rounded-full bg-white/80 px-3 py-1 text-center text-[13px] text-ink-2">{m.body}</div>
          if (m.type === 'note') return (
            <div key={m.id} className="mx-auto max-w-md rounded-xl border border-marigold/40 bg-[#fdf6e3] px-3 py-2 text-[14.5px]"><div className="mb-0.5 flex items-center gap-1 text-[12px] font-semibold text-[#8a5a00]"><Lock size={12} />Note by {m.author}, only your team sees this</div>{m.body}</div>
          )
          const out = m.direction === 'out'
          return (
            <div key={m.id} className={clsx('flex', out ? 'justify-end' : 'justify-start')}>
              <div className={clsx('max-w-[78%] whitespace-pre-line rounded-2xl px-3 py-2 text-[15px] shadow-sm', out ? 'rounded-tr-sm bg-bubble' : 'rounded-tl-sm bg-white')}>
                {out && m.author && <div className="mb-0.5 text-[12px] font-semibold text-leaf">{m.type === 'template' ? `Template, sent by ${m.author}` : m.author}</div>}
                <Attachment m={m} />
                <WaText text={m.body} />
                {out && m.status === 'failed' && <FailureReason message={m} />}
                <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-ink-3">{clock(m.created_at)}{out && <Ticks status={m.status} />}</div>
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>

      <div className="relative border-t border-line bg-white p-3">
        {aiOpen && <>
          <button className="fixed inset-0 z-10 cursor-default" aria-label="Close AI menu" onClick={() => setAiOpen(false)} />
          <div role="menu" className="absolute bottom-full left-3 z-20 mb-2 w-64 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lg">
            <button role="menuitem" onClick={() => runAi(() => aiSuggestReply(convo.id))} className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-mist"><Sparkles size={15} className="text-leaf" />Draft a reply</button>
            <div className="mx-3 my-1 border-t border-line" />
            {AI_REWRITES.map(([how, label]) => <button role="menuitem" key={how} disabled={!text.trim()} onClick={() => runAi(() => aiRewrite(text, how))} className="w-full px-3 py-1.5 text-left text-[14.5px] hover:bg-mist disabled:text-ink-3 disabled:hover:bg-transparent">{label}</button>)}
            {!text.trim() && <p className="px-3 pb-1.5 text-[12px] text-ink-3">Type a message to rewrite or translate it.</p>}
          </div>
        </>}
        {windowOpen ? (
          <div className="mb-2 flex items-center gap-2.5 text-[13px] text-ink-2" title="WhatsApp lets you send any message for 24 hours after the customer’s last message. After that, only approved templates.">
            <Clock size={14} className="shrink-0" />
            <span className="shrink-0 font-semibold">Reply window: {hoursLeft}h left</span>
            <span className="h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-[#e6e6df]" aria-hidden="true"><span className="block h-full rounded-full bg-black transition-[width] duration-700" style={{ width: `${Math.min(100, (hoursLeft / 24) * 100)}%` }} /></span>
            <span className="hidden truncate text-ink-3 sm:inline">Any message is allowed until it closes.</span>
          </div>
        ) : (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#fdf1d6] px-3 py-2 text-sm text-[#8a5a00]">
            <Clock size={15} />The 24-hour window has closed. Send an approved template to restart the chat.
            <Button size="sm" variant="dark" className="ml-auto" onClick={() => setTplOpen(true)}>Send template</Button>
          </div>
        )}
        {slash.length > 0 && (
          <ul className="mb-2 max-h-48 overflow-y-auto rounded-xl border border-line">
            {slash.map((qr) => <li key={qr.id}><button onClick={() => setText(qr.text)} className="w-full px-3 py-2 text-left hover:bg-mist"><b className="mr-2">{qr.shortcut}</b><span className="text-ink-2">{qr.text}</span></button></li>)}
          </ul>
        )}
        <div className={clsx('flex items-end gap-2 rounded-2xl border p-1.5', note ? 'border-marigold bg-[#fffaf0]' : 'border-line')}>
          <button onClick={() => setNote((n) => !n)} aria-pressed={note} className={clsx('rounded-full p-2', note ? 'text-[#8a5a00]' : 'text-ink-3 hover:bg-mist')} aria-label="Private note" title="Private note"><StickyNote size={20} /></button>
          <button onClick={() => setTplOpen(true)} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Send template" title="Send template"><FileText size={20} /></button>
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,.doc,.docx,.xls,.xlsx" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            if (f.size > 16 * 1024 * 1024) { toast('Files must be under 16 MB', 'error'); return }
            setUploading(true)
            try { await sendMedia(convo.id, f, text.trim() || undefined); setText('') } catch (x) { toast(x instanceof Error ? x.message : 'Upload failed', 'error') } finally { setUploading(false) }
          }} />
          <button onClick={() => fileRef.current?.click()} disabled={!windowOpen || uploading} className="rounded-full p-2 text-ink-3 hover:bg-mist disabled:opacity-40" aria-label="Attach file" title={uploading ? 'Uploading…' : 'Attach file'}><Paperclip size={20} /></button>
          <button onClick={() => setFormOpen(true)} disabled={!windowOpen} className="rounded-full p-2 text-ink-3 hover:bg-mist disabled:opacity-40" aria-label="Send a form" title="Send a form"><ClipboardList size={20} /></button>
          <button onClick={() => setProductOpen(true)} disabled={!windowOpen} className="rounded-full p-2 text-ink-3 hover:bg-mist disabled:opacity-40" aria-label="Send a product" title="Send a product"><ShoppingBag size={20} /></button>
          <button onClick={() => setAiOpen((o) => !o)} disabled={(!windowOpen && !note) || aiBusy} aria-expanded={aiOpen} aria-haspopup="menu" className="rounded-full p-2 text-ink-3 hover:bg-mist disabled:opacity-40" aria-label="Write with AI" title={aiBusy ? 'Writing…' : 'Write with AI'}><Sparkles size={20} className={aiBusy ? 'animate-pulse text-leaf' : ''} /></button>
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} rows={text.includes('\n') || text.length > 70 ? 3 : 1} disabled={(!windowOpen && !note) || aiBusy}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
            placeholder={aiBusy ? 'AI is writing…' : note ? 'Write a private note for your team' : windowOpen ? 'Type a reply, or / for saved replies' : 'Window closed: send a template or write a note'}
            className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 outline-none disabled:cursor-not-allowed"
          />
          <button onClick={send} disabled={!text.trim()} className="grid h-10 w-10 place-items-center rounded-full bg-leaf text-white disabled:opacity-40" aria-label={note ? 'Save note' : 'Send'}><Send size={18} /></button>
        </div>
      </div>
      <TemplatePicker open={tplOpen} onClose={() => setTplOpen(false)} convo={convo} contact={contact} />
      <FormPicker open={formOpen} onClose={() => setFormOpen(false)} conversationId={convo.id} />
      <ProductPicker open={productOpen} onClose={() => setProductOpen(false)} convo={convo} />
      {followOpen && <NewFollowup onClose={() => setFollowOpen(false)} contactId={convo.contact_id} conversationId={convo.id} />}
      {contact && <Modal open={info} onClose={() => setInfo(false)} title="Contact details"><div className="-mx-5 -my-4"><ContactPanel contact={contact} /></div></Modal>}
    </div>
  )
}

function TemplatePicker({ open, onClose, convo, contact }: { open: boolean; onClose: () => void; convo: Conversation; contact?: Contact }) {
  const toast = useToast()
  const { rows: templates } = useTable('templates')
  const approved = templates.filter((t) => t.status === 'approved')
  const [sel, setSel] = useState<Template | null>(null)
  const [vars, setVars] = useState<Record<string, string>>({})
  const nVars = sel ? [...new Set([...sel.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))] : []
  useEffect(() => { if (sel) setVars({ '1': contact?.name.split(' ')[0] ?? '' }) }, [sel, contact])
  return (
    <Modal open={open} onClose={() => { setSel(null); onClose() }} title={sel ? `Send ${sel.name}` : 'Choose a template'} wide
      footer={sel && <><Button variant="ghost" onClick={() => setSel(null)}>Back</Button><Button onClick={async () => {
        const body = fillVars(sel.body, vars)
        await sendMessage(convo.id, body, { type: 'template', templateId: sel.id, author: 'You', variables: vars })
        await db.update('conversations', convo.id, { status: 'open' })
        toast('Template sent'); setSel(null); onClose()
      }}>Send template</Button></>}>
      {!sel ? (
        <ul className="divide-y divide-line">
          {approved.map((t) => (
            <li key={t.id}><button onClick={() => setSel(t)} className="w-full py-3 text-left hover:bg-mist">
              <div className="flex items-center gap-2"><b>{t.name}</b><Badge tone={t.category === 'marketing' ? 'amber' : t.category === 'utility' ? 'blue' : 'grey'} className="capitalize">{t.category}</Badge></div>
              <p className="mt-1 line-clamp-2 text-ink-2">{t.body}</p>
            </button></li>
          ))}
          {!approved.length && <li className="py-6 text-ink-3">No approved templates yet. Create one in Templates.</li>}
        </ul>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            {nVars.map((v) => (
              <label key={v} className="block"><span className="label">Variable {`{{${v}}}`}</span><input className="field" value={vars[v] ?? ''} onChange={(e) => setVars({ ...vars, [v]: e.target.value })} /></label>
            ))}
            {!nVars.length && <p className="text-ink-3">This template has no variables.</p>}
          </div>
          <div className="chat-wall rounded-2xl p-4"><div className="ml-auto max-w-[90%] whitespace-pre-line rounded-2xl rounded-tr-sm bg-bubble px-3 py-2 shadow-sm">{fillVars(sel.body, vars)}</div></div>
        </div>
      )}
    </Modal>
  )
}

function ContactPanel({ contact }: { contact: Contact }) {
  const toast = useToast()
  const { rows: orders } = useTable('orders')
  const [tag, setTag] = useState('')
  const [notes, setNotes] = useState(contact.notes ?? '')
  useEffect(() => setNotes(contact.notes ?? ''), [contact.id, contact.notes])
  const theirOrders = orders.filter((o) => o.contact_id === contact.id)
  return (
    <div className="p-5">
      <div className="text-center">
        <div className="mx-auto w-fit"><Avatar name={contact.name} size={64} /></div>
        <h2 className="mt-2 text-lg font-bold">{contact.name}</h2>
        <p className="text-ink-3">{contact.phone}</p>
        {!contact.opted_in && <Badge tone="red" className="mt-2">Opted out of marketing</Badge>}
      </div>
      <dl className="mt-5 space-y-3 text-[15px]">
        <div><dt className="text-sm text-ink-3">Stage</dt><dd>
          <select className="field mt-1 py-1.5 capitalize" value={contact.stage} onChange={(e) => { db.update('contacts', contact.id, { stage: e.target.value as Stage }); toast('Stage updated') }}>
            {STAGES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
          </select>
        </dd></div>
        <div className="flex justify-between"><dt className="text-ink-3">Deal value</dt><dd className="tabular-nums">{contact.deal_value ? inr(contact.deal_value) : '–'}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-3">Source</dt><dd>{contact.source}</dd></div>
        {Object.entries(contact.attributes ?? {}).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-ink-3">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="mt-5">
        <div className="text-sm text-ink-3">Tags</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {contact.tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-0.5 text-[13px]"><Tag size={11} />{t}
              <button onClick={() => db.update('contacts', contact.id, { tags: contact.tags.filter((x) => x !== t) })} aria-label={`Remove tag ${t}`}><X size={12} /></button>
            </span>
          ))}
        </div>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (tag.trim() && !contact.tags.includes(tag.trim())) db.update('contacts', contact.id, { tags: [...contact.tags, tag.trim()] }); setTag('') }}>
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add tag" className="field py-1.5" />
          <Button size="sm" variant="outline">Add</Button>
        </form>
      </div>
      <div className="mt-5">
        <label className="text-sm text-ink-3" htmlFor="cnotes">Notes</label>
        <textarea id="cnotes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (contact.notes ?? '') && db.update('contacts', contact.id, { notes })} className="field mt-1 text-[15px]" placeholder="Anything the team should know" />
      </div>
      <div className="mt-5">
        <div className="text-sm text-ink-3">Orders</div>
        {theirOrders.length ? (
          <ul className="mt-1.5 space-y-1.5">{theirOrders.map((o) => <li key={o.id} className="flex justify-between rounded-lg bg-mist px-3 py-2 text-[15px]"><span>#{o.id.replace('o', '')}</span><span className="capitalize text-ink-2">{o.status}</span><b className="tabular-nums">{inr(o.total)}</b></li>)}</ul>
        ) : <p className="mt-1 text-[15px] text-ink-3">No orders yet.</p>}
      </div>
    </div>
  )
}

function Attachment({ m }: { m: Message }) {
  const path = (m.meta as { media_path?: string } | undefined)?.media_path
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { if (path) mediaUrl(path).then(setUrl) }, [path])
  if (m.type === 'image') return url ? <img src={url} alt="" className="mb-1 max-h-64 rounded-lg" /> : <div className="mb-1 grid h-32 w-48 place-items-center rounded-lg bg-mist text-[13px] text-ink-3">Image</div>
  if (m.type === 'document' || m.type === 'video' || m.type === 'audio') return (
    <a href={url ?? undefined} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-2 rounded-lg bg-mist px-3 py-2 text-[13px] font-medium"><FileIcon size={16} />{url ? 'Open file' : m.type === 'audio' ? 'Voice note' : 'File'}</a>
  )
  return null
}

/** WhatsApp formatting: *bold*, _italic_, ~strike~ and `mono`, the way the customer sees it. */
function WaText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g)
  return <>{parts.map((p, i) => {
    if (p.length > 2 && p[0] === p[p.length - 1]) {
      const inner = p.slice(1, -1)
      if (p[0] === '*') return <b key={i}>{inner}</b>
      if (p[0] === '_') return <i key={i}>{inner}</i>
      if (p[0] === '~') return <s key={i}>{inner}</s>
      if (p[0] === '`') return <code key={i} className="font-mono text-[13px]">{inner}</code>
    }
    return p
  })}</>
}

function ProductPicker({ open, onClose, convo }: { open: boolean; onClose: () => void; convo: Conversation }) {
  const toast = useToast()
  const { rows } = useTable('products')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const list = rows.filter((p) => p.active && `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q.toLowerCase()))
  async function share(p: (typeof rows)[number], withLink: boolean) {
    setBusy(p.id + (withLink ? ':pay' : ''))
    try {
      if (withLink) {
        const r = await createPaymentLink({ contact_id: convo.contact_id, amount: p.price, description: p.name, send: true })
        if (r.warning) toast(r.warning, 'error'); else toast('Product and payment link sent')
      } else {
        const was = p.compare_at && p.compare_at > p.price ? ` (was ${inr(p.compare_at)})` : ''
        const card = `*${p.name}*\n${inr(p.price)}${was}${p.description ? `\n${p.description}` : ''}\n${p.stock > 0 ? 'In stock. Reply to order.' : 'Out of stock right now. Reply to be told when it is back.'}`
        if (p.image_url) await sendImageLink(convo.id, p.image_url, card); else await sendMessage(convo.id, card)
        toast('Product sent')
      }
      onClose()
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not send', 'error') } finally { setBusy('') }
  }
  return (
    <Modal open={open} onClose={onClose} title="Send a product" wide>
      <input className="field mb-3" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" aria-label="Search products" />
      {!list.length && <p className="py-6 text-center text-ink-3">No products yet. Add them in Catalog and orders.</p>}
      <ul className="divide-y divide-line">
        {list.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
            {p.image_url ? <img src={p.image_url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : <span className="h-10 w-10 shrink-0 rounded-lg" style={{ background: p.color }} aria-hidden />}
            <div className="min-w-0 flex-1"><div className="truncate font-semibold">{p.name}</div><div className="text-sm text-ink-3">{inr(p.price)} · {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</div></div>
            <Button size="sm" variant="outline" disabled={!!busy} onClick={() => share(p, false)}>{busy === p.id ? 'Sending…' : 'Send details'}</Button>
            <Button size="sm" disabled={!!busy || p.stock <= 0} onClick={() => share(p, true)}>{busy === p.id + ':pay' ? 'Creating link…' : 'Send with payment link'}</Button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}

function FormPicker({ open, onClose, conversationId }: { open: boolean; onClose: () => void; conversationId: string }) {
  const toast = useToast()
  const { rows } = useTable('forms')
  const published = rows.filter((f) => f.status === 'published')
  return (
    <Modal open={open} onClose={onClose} title="Send a form">
      <ul className="divide-y divide-line">
        {published.map((f) => (
          <li key={f.id}><button className="w-full py-3 text-left hover:bg-mist" onClick={async () => {
            try { await sendForm(conversationId, f.id, f.name); toast('Form sent'); onClose() } catch (e) { toast(e instanceof Error ? e.message : 'Could not send', 'error') }
          }}><b>{f.name}</b><p className="text-ink-2">{f.description}</p></button></li>
        ))}
        {!published.length && <li className="py-6 text-ink-3">Publish a form in Forms first.</li>}
      </ul>
    </Modal>
  )
}
