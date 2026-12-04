import clsx from 'clsx'
import { FileText, Plus, Sparkles, Trash, X } from 'lucide-react'
import { useState } from 'react'
import { countVars, META_RATES_INR, timeAgo } from '../../lib/format'
import { db, submitTemplate, useTable } from '../../lib/store'
import { aiWriteTemplate, syncTemplates } from '../../lib/actions'
import type { Template, TemplateButton } from '../../lib/types'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Tabs, useToast } from '../../components/ui'

const statusTone = { approved: 'green', pending: 'blue', rejected: 'red', draft: 'grey', paused: 'amber' } as const
const catTone = { marketing: 'amber', utility: 'blue', authentication: 'grey' } as const

export default function Templates() {
  const toast = useToast()
  const { rows } = useTable('templates')
  const [filter, setFilter] = useState<'all' | Template['status']>('all')
  const [edit, setEdit] = useState<Template | 'new' | null>(null)
  const list = rows.filter((t) => filter === 'all' || t.status === filter)
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Templates" sub="Pre-approved messages you can send anytime, including outside the 24-hour reply window. Meta reviews each one, usually within a day."
        actions={<><Button variant="outline" onClick={async () => { try { const r = await syncTemplates(); toast(`Statuses refreshed from Meta (${r.synced} updated)`) } catch (e) { toast(e instanceof Error ? e.message : 'Sync failed', 'error') } }}>Refresh from Meta</Button><Button onClick={() => setEdit('new')}><Plus size={16} />New template</Button></>} />
      <Tabs className="mb-4" value={filter} onChange={setFilter} items={[{ value: 'all', label: `All ${rows.length}` }, { value: 'approved', label: 'Approved' }, { value: 'pending', label: 'In review' }, { value: 'rejected', label: 'Rejected' }, { value: 'draft', label: 'Drafts' }]} />
      {!list.length ? <EmptyState icon={<FileText />} title="No templates here" body="Create a template for order updates, offers or one-time passwords." action={<Button onClick={() => setEdit('new')}>New template</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <Panel key={t.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><h2 className="truncate font-bold">{t.name}</h2><div className="mt-1 flex flex-wrap gap-1.5"><Badge tone={catTone[t.category]} className="capitalize">{t.category}</Badge><Badge tone={statusTone[t.status]} className="capitalize">{t.status === 'pending' ? 'In review' : t.status}</Badge><span className="text-sm text-ink-3">{t.language.toUpperCase()}</span></div></div>
              </div>
              <div className="chat-wall mt-3 flex-1 rounded-xl p-3"><Preview t={t} compact /></div>
              {t.status === 'rejected' && t.rejection_reason && <p className="mt-3 rounded-lg bg-[#fde4e4] px-3 py-2 text-sm text-[#a32020]">{t.rejection_reason}</p>}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-sm text-ink-3">Updated {timeAgo(t.updated_at)}</span>
                <Button size="sm" variant="outline" onClick={() => setEdit(t)}>{t.status === 'approved' ? 'View' : 'Edit'}</Button>
              </div>
            </Panel>
          ))}
        </div>
      )}
      {edit && <Editor initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

export function Preview({ t, compact }: { t: Pick<Template, 'header_type' | 'header_text' | 'body' | 'footer' | 'buttons'>; compact?: boolean }) {
  return (
    <div className={clsx('ml-auto max-w-[92%] overflow-hidden rounded-2xl rounded-tr-sm bg-white shadow-sm', compact && 'text-[14px]')}>
      {t.header_type === 'image' && <div className="aspect-[1.9] bg-gradient-to-br from-[#7a1f2b] via-[#a33a3a] to-[#e9c46a]" />}
      {t.header_type === 'video' && <div className="grid aspect-[1.9] place-items-center bg-ink text-white/70">Video</div>}
      {t.header_type === 'document' && <div className="m-2 rounded-lg bg-mist px-3 py-2 text-sm">Document.pdf</div>}
      <div className="px-3 py-2">
        {t.header_type === 'text' && t.header_text && <div className="mb-1 font-bold">{t.header_text}</div>}
        <div className={clsx('whitespace-pre-line', compact && 'line-clamp-4')}>{t.body || 'Your message'}</div>
        {t.footer && <div className="mt-1 text-[12px] text-ink-3">{t.footer}</div>}
      </div>
      {t.buttons.map((b, i) => <div key={i} className="border-t border-line py-2 text-center text-[14px] font-semibold text-tick">{b.text || 'Button'}</div>)}
    </div>
  )
}

function Editor({ initial, onClose }: { initial: Template | null; onClose: () => void }) {
  const toast = useToast()
  const locked = initial?.status === 'approved' || initial?.status === 'pending'
  const [t, setT] = useState<Omit<Template, 'id' | 'created_at' | 'updated_at' | 'status'>>(() => initial ?? {
    name: '', category: 'marketing', language: 'en', header_type: 'none', header_text: '', body: 'Hi {{1}}, ', footer: 'Reply STOP to opt out', buttons: [], rejection_reason: null,
  })
  const set = (p: Partial<typeof t>) => setT((s) => ({ ...s, ...p }))
  const [brief, setBrief] = useState('')
  const [writing, setWriting] = useState(false)
  async function writeWithAi() {
    setWriting(true)
    try {
      const r = await aiWriteTemplate(brief, t.category, t.language)
      set({ body: r.body, footer: r.footer, name: t.name || r.name, ...(t.category === 'authentication' ? { buttons: [{ type: 'copy_code', text: 'Copy code', value: '' }] } : {}) })
      toast('Draft written. Check it before you submit.')
    } catch (e) { toast(e instanceof Error ? e.message : 'AI is not available right now', 'error') } finally { setWriting(false) }
  }
  const nameOk = /^[a-z0-9_]{1,512}$/.test(t.name)
  const issues = [
    !nameOk && 'Name can only use lowercase letters, numbers and underscores.',
    t.body.length > 1024 && 'Body must be 1,024 characters or fewer.',
    t.category !== 'authentication' && /^\s*\{\{\d+\}\}|\{\{\d+\}\}\s*$/.test(t.body.trim()) && 'Meta rejects templates that start or end with a variable.',
    t.category === 'authentication' && t.buttons.some((b) => b.type === 'url') && 'Authentication templates cannot contain links.',
    t.category === 'marketing' && !/stop|opt.?out|unsubscribe/i.test(`${t.footer} ${t.body}`) && 'Add an opt-out line such as "Reply STOP to opt out" to marketing templates.',
  ].filter(Boolean) as string[]

  async function save(submit: boolean) {
    const row = { ...t, updated_at: new Date().toISOString() }
    try {
      let saved: Template
      if (initial) { await db.update('templates', initial.id, { ...row, status: 'draft' }); saved = { ...initial, ...row, status: 'draft' } }
      else saved = await db.insert('templates', { ...row, status: 'draft' })
      onClose()
      if (submit) { toast('Submitted to Meta for review'); const st = await submitTemplate(saved); if (st === 'approved') toast(`${saved.name} was approved`) }
      else toast('Draft saved')
    } catch (x) { toast(x instanceof Error ? x.message : 'Could not save', 'error') }
  }
  const addButton = (type: TemplateButton['type']) => t.buttons.length < 3 && set({ buttons: [...t.buttons, { type, text: type === 'copy_code' ? 'Copy code' : '', value: '' }] })
  const rate = META_RATES_INR[t.category]

  return (
    <Modal open onClose={onClose} wide title={initial ? initial.name : 'New template'}
      footer={locked ? <Button variant="outline" onClick={onClose}>Close</Button> : <>
        {initial && <Button variant="ghost" className="mr-auto text-rose" onClick={async () => { await db.remove('templates', initial.id); toast('Template deleted'); onClose() }}><Trash size={16} />Delete</Button>}
        <Button variant="outline" disabled={!nameOk} onClick={() => save(false)}>Save draft</Button>
        <Button disabled={issues.length > 0} onClick={() => save(true)}>Submit for review</Button>
      </>}>
      <fieldset disabled={locked} className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          {locked && <p className="rounded-lg bg-tick-soft px-3 py-2 text-sm text-[#1d5fae]">Approved and in-review templates can’t be edited. Duplicate it under a new name to make changes.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">Name</span><input className="field" value={t.name} onChange={(e) => set({ name: e.target.value.toLowerCase().replace(/\s+/g, '_') })} placeholder="order_update" /></label>
            <label><span className="label">Language</span><select className="field" value={t.language} onChange={(e) => set({ language: e.target.value })}>{[['en', 'English'], ['hi', 'Hindi'], ['te', 'Telugu'], ['ta', 'Tamil'], ['kn', 'Kannada'], ['mr', 'Marathi'], ['bn', 'Bengali']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          </div>
          <div>
            <span className="label">Category</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['marketing', 'utility', 'authentication'] as const).map((c) => (
                <button type="button" key={c} onClick={() => set({ category: c })} aria-pressed={t.category === c} className={clsx('rounded-xl border p-2.5 text-left', t.category === c ? 'border-forest bg-bubble/40' : 'border-line')}>
                  <div className="font-semibold capitalize">{c}</div>
                  <div className="text-[13px] text-ink-3">{c === 'marketing' ? 'Offers, launches' : c === 'utility' ? 'Orders, reminders' : 'One-time codes'}</div>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[13px] text-ink-3">Meta charges about ₹{rate} per delivered {t.category} message in India.</p>
          </div>
          {!locked && (
            <div className="rounded-xl border border-dashed border-line p-3">
              <label htmlFor="tpl-brief" className="label flex items-center gap-1.5"><Sparkles size={14} className="text-leaf" />Write with AI</label>
              <div className="flex gap-2">
                <input id="tpl-brief" className="field flex-1 py-2" maxLength={500} value={brief} onChange={(e) => setBrief(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && brief.trim() && !writing) { e.preventDefault(); void writeWithAi() } }} placeholder="Diwali sale, 20% off silk sarees till Sunday" />
                <Button type="button" size="sm" variant="outline" disabled={!brief.trim() || writing} onClick={writeWithAi}>{writing ? 'Writing…' : 'Write'}</Button>
              </div>
              <p className="mt-1 text-[12px] text-ink-3">Writes the body and footer for the category and language you picked, following Meta's rules.</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <label><span className="label">Header</span><select className="field" value={t.header_type} onChange={(e) => set({ header_type: e.target.value as Template['header_type'] })}>{['none', 'text', 'image', 'video', 'document'].map((h) => <option key={h} value={h} className="capitalize">{h}</option>)}</select></label>
            {t.header_type === 'text' && <label><span className="label">Header text</span><input className="field" maxLength={60} value={t.header_text ?? ''} onChange={(e) => set({ header_text: e.target.value })} /></label>}
          </div>
          <label className="block">
            <span className="label flex justify-between"><span>Body</span><span className="tabular-nums">{t.body.length}/1024</span></span>
            <textarea className="field" rows={5} value={t.body} onChange={(e) => set({ body: e.target.value })} />
            <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-ink-3">{countVars(t.body)} variables.
              <button type="button" className="font-semibold text-forest underline" onClick={() => set({ body: `${t.body}{{${countVars(t.body) + 1}}}` })}>Add variable</button>
            </span>
          </label>
          <label className="block"><span className="label">Footer (optional)</span><input className="field" maxLength={60} value={t.footer ?? ''} onChange={(e) => set({ footer: e.target.value })} /></label>
          <div>
            <span className="label">Buttons (up to 3)</span>
            <div className="space-y-2">
              {t.buttons.map((b, i) => (
                <div key={i} className="flex flex-wrap gap-2">
                  <span className="grid h-10 place-items-center rounded-lg bg-mist px-2 text-[13px] font-semibold capitalize">{b.type.replace('_', ' ')}</span>
                  <input className="field flex-1 py-2" placeholder="Button text" maxLength={25} value={b.text} onChange={(e) => set({ buttons: t.buttons.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
                  {(b.type === 'url' || b.type === 'phone') && <input className="field flex-1 py-2" placeholder={b.type === 'url' ? 'https://' : '+91'} value={b.value ?? ''} onChange={(e) => set({ buttons: t.buttons.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />}
                  <button type="button" onClick={() => set({ buttons: t.buttons.filter((_, j) => j !== i) })} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Remove button"><X size={16} /></button>
                </div>
              ))}
            </div>
            {t.buttons.length < 3 && <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => addButton('quick_reply')}>Quick reply</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addButton('url')}>Website link</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addButton('phone')}>Call number</Button>
              {t.category === 'authentication' && <Button type="button" size="sm" variant="outline" onClick={() => addButton('copy_code')}>Copy code</Button>}
            </div>}
          </div>
        </div>
        <div>
          <div className="label">Preview</div>
          <div className="chat-wall sticky top-0 rounded-2xl p-4"><Preview t={t} /></div>
          {!locked && issues.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-sm text-[#8a5a00]">{issues.map((i) => <li key={i} className="rounded-lg bg-[#fdf1d6] px-3 py-2">{i}</li>)}</ul>
          )}
        </div>
      </fieldset>
    </Modal>
  )
}
