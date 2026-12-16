import clsx from 'clsx'
import { Download, Search, Upload, UserPlus, Users } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { contactPhone } from '../../lib/contactPhone'
import { inr, timeAgo } from '../../lib/format'
import { db, useTable } from '../../lib/store'
import type { Contact, Stage } from '../../lib/types'
import { Avatar, Badge, Button, EmptyState, Modal, PageHeader, Panel, Tabs, useToast } from '../../components/ui'

const STAGES: Stage[] = ['new', 'contacted', 'qualified', 'won', 'lost']
const stageTone: Record<Stage, 'grey' | 'blue' | 'amber' | 'green' | 'red'> = { new: 'grey', contacted: 'blue', qualified: 'amber', won: 'green', lost: 'red' }

function parseCsv(text: string) {
  const lines = text.trim().split(/\r?\n/)
  const head = lines.shift()?.split(',').map((h) => h.trim().toLowerCase()) ?? []
  return lines.map((l) => {
    const cells = l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']))
  })
}

export default function Contacts() {
  const toast = useToast()
  const nav = useNavigate()
  const { rows } = useTable('contacts')
  const [view, setView] = useState<'table' | 'pipeline'>('table')
  const [q, setQ] = useState('')
  const [stage, setStage] = useState<Stage | ''>('')
  const [tag, setTag] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [edit, setEdit] = useState<Contact | 'new' | null>(null)
  const [bulkTag, setBulkTag] = useState('')
  const file = useRef<HTMLInputElement>(null)

  const tags = useMemo(() => [...new Set(rows.flatMap((r) => r.tags))].sort(), [rows])
  const list = rows.filter((r) => (!stage || r.stage === stage) && (!tag || r.tags.includes(tag)) && (!q || `${r.name} ${r.phone} ${r.email ?? ''}`.toLowerCase().includes(q.toLowerCase())))
  const allSel = list.length > 0 && list.every((r) => sel.has(r.id))

  async function importCsv(f: File) {
    const recs = parseCsv(await f.text())
    const known = new Set(rows.map((r) => contactPhone(r.phone)))
    let n = 0, duplicates = 0
    for (const r of recs) {
      if (!r.phone) continue
      const phone = contactPhone(r.phone)
      if (known.has(phone)) { duplicates++; continue }
      await db.insert('contacts', { name: r.name || r.phone, phone, email: r.email || null, tags: r.tags ? r.tags.split(/[;|]/).map((t) => t.trim()).filter(Boolean) : ['Imported'], stage: 'new', source: 'CSV import', opted_in: (r.opted_in ?? 'yes').toLowerCase() !== 'no' })
      known.add(phone)
      n++
    }
    toast(`Imported ${n} contacts${duplicates ? `. Skipped ${duplicates} duplicate numbers.` : ''}`)
  }

  function exportCsv() {
    const head = 'name,phone,email,stage,tags,source,opted_in'
    const body = list.map((r) => [r.name, r.phone, r.email ?? '', r.stage, r.tags.join(';'), r.source, r.opted_in ? 'yes' : 'no'].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([head + '\n' + body], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'convowins-contacts.csv'; a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Contacts" sub="Everyone who has messaged you or opted in. Tags and stages power broadcasts and automations."
        actions={<>
          <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} />
          <Button variant="outline" onClick={() => file.current?.click()}><Upload size={16} />Import CSV</Button>
          <Button variant="outline" onClick={exportCsv}><Download size={16} />Export</Button>
          <Button onClick={() => setEdit('new')}><UserPlus size={16} />Add contact</Button>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs value={view} onChange={setView} items={[{ value: 'table', label: 'List' }, { value: 'pipeline', label: 'Pipeline' }]} />
        <label className="relative ml-auto w-full max-w-xs">
          <span className="sr-only">Search contacts</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="field py-2 pl-9" placeholder="Search name, phone, email" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select aria-label="Filter by stage" className="field w-auto py-2 capitalize" value={stage} onChange={(e) => setStage(e.target.value as Stage | '')}>
          <option value="">All stages</option>{STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select aria-label="Filter by tag" className="field w-auto py-2" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>

      {sel.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-white">
          <b>{sel.size} selected</b>
          <form className="flex gap-2" onSubmit={async (e) => {
            e.preventDefault(); if (!bulkTag.trim()) return
            for (const id of sel) { const c = rows.find((r) => r.id === id); if (c && !c.tags.includes(bulkTag)) await db.update('contacts', id, { tags: [...c.tags, bulkTag.trim()] }) }
            toast(`Tagged ${sel.size} contacts`); setBulkTag('')
          }}>
            <input value={bulkTag} onChange={(e) => setBulkTag(e.target.value)} placeholder="Tag name" className="rounded-full px-3 py-1 text-ink" />
            <Button size="sm" variant="light">Add tag</Button>
          </form>
          <Button size="sm" variant="light" onClick={() => nav('/app/broadcasts?new=1&audience=selected', { state: { contactIds: [...sel] } })}>Broadcast to them</Button>
          <Button size="sm" variant="ghost" className="ml-auto text-white hover:bg-white/10" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}

      {!rows.length ? (
        <EmptyState icon={<Users />} title="No contacts yet" body="Import a CSV with name and phone columns, or contacts appear here when customers message you." action={<Button onClick={() => file.current?.click()}>Import CSV</Button>} />
      ) : view === 'table' ? (
        <Panel className="overflow-hidden">
          <div className="scroll-x">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="border-b border-line bg-mist text-sm text-ink-2">
                <tr>
                  <th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(list.map((r) => r.id)))} /></th>
                  <th className="py-3 pr-3 font-medium">Name</th><th className="py-3 pr-3 font-medium">Stage</th><th className="py-3 pr-3 font-medium">Tags</th><th className="py-3 pr-3 font-medium">Source</th><th className="py-3 pr-3 text-right font-medium">Deal</th><th className="py-3 pr-4 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-b border-line hover:bg-mist/60" onClick={() => setEdit(r)}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.has(r.id)} onChange={() => { const s = new Set(sel); if (s.has(r.id)) s.delete(r.id); else s.add(r.id); setSel(s) }} /></td>
                    <td className="py-3 pr-3"><div className="flex items-center gap-3"><Avatar name={r.name} size={32} /><div className="leading-tight"><div className="font-semibold">{r.name}</div><div className="text-sm text-ink-3">{r.phone}{!r.opted_in && ' · opted out'}</div></div></div></td>
                    <td className="py-3 pr-3"><Badge tone={stageTone[r.stage]} className="capitalize">{r.stage}</Badge></td>
                    <td className="py-3 pr-3"><div className="flex flex-wrap gap-1">{r.tags.map((t) => <span key={t} className="rounded bg-mist px-1.5 text-[13px]">{t}</span>)}</div></td>
                    <td className="py-3 pr-3 text-ink-2">{r.source}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{r.deal_value ? inr(r.deal_value) : '–'}</td>
                    <td className="whitespace-nowrap py-3 pr-4 text-ink-3">{r.last_seen_at ? timeAgo(r.last_seen_at) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && <p className="p-8 text-center text-ink-3">No contacts match these filters.</p>}
        </Panel>
      ) : (
        <div className="scroll-x"><div className="grid min-w-[900px] grid-cols-5 gap-3">
          {STAGES.map((s) => {
            const col = list.filter((r) => r.stage === s)
            return (
              <div key={s} className="rounded-2xl bg-white/60 p-2"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { const id = e.dataTransfer.getData('text'); if (id) { db.update('contacts', id, { stage: s }); toast(`Moved to ${s}`) } }}>
                <div className="flex items-baseline justify-between px-2 py-1.5"><b className="capitalize">{s}</b><span className="text-sm text-ink-3 tabular-nums">{inr(col.reduce((a, c) => a + (c.deal_value ?? 0), 0))}</span></div>
                <div className="space-y-2">
                  {col.map((r) => (
                    <div key={r.id} draggable onDragStart={(e) => e.dataTransfer.setData('text', r.id)} onClick={() => setEdit(r)}
                      className={clsx('cursor-grab rounded-xl border border-line bg-white p-3 shadow-sm active:cursor-grabbing')}>
                      <div className="font-semibold">{r.name}</div>
                      <div className="text-sm text-ink-3">{r.source}</div>
                      {r.deal_value ? <div className="mt-1 font-semibold tabular-nums">{inr(r.deal_value)}</div> : null}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div></div>
      )}

      <ContactModal value={edit} contacts={rows} onClose={() => setEdit(null)} />
    </div>
  )
}

function ContactModal({ value, contacts, onClose }: { value: Contact | 'new' | null; contacts: Contact[]; onClose: () => void }) {
  const toast = useToast()
  const c = value && value !== 'new' ? value : null
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    let phone = contactPhone(f.phone)
    if (contacts.some((other) => other.id !== c?.id && contactPhone(other.phone) === phone)) {
      if (!c || contactPhone(c.phone) !== phone) {
        toast('This number is already saved. Edit the existing contact instead.', 'error')
        return
      }
      // Legacy duplicates must still allow edits such as opting out until they are reconciled.
      phone = c.phone
    }
    const row = { name: f.name, phone, email: f.email || null, stage: f.stage as Stage, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), deal_value: f.deal ? Number(f.deal) : null, opted_in: f.opted_in === 'on', notes: f.notes || null }
    try {
      if (c) await db.update('contacts', c.id, row)
      else await db.insert('contacts', { ...row, source: 'Added manually', attributes: {} })
      toast(c ? 'Contact saved' : 'Contact added'); onClose()
    } catch (x) { toast(x instanceof Error ? x.message : 'Could not save', 'error') }
  }
  return (
    <Modal open={!!value} onClose={onClose} title={c ? c.name : 'Add contact'}>
      <form key={c?.id ?? 'new'} onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Name</span><input name="name" required defaultValue={c?.name} className="field" /></label>
        <label><span className="label">WhatsApp number</span><input name="phone" required defaultValue={c?.phone ?? '+91 '} className="field" /></label>
        <label><span className="label">Email</span><input name="email" type="email" defaultValue={c?.email ?? ''} className="field" /></label>
        <label><span className="label">Stage</span><select name="stage" defaultValue={c?.stage ?? 'new'} className="field capitalize">{STAGES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        <label><span className="label">Tags, comma separated</span><input name="tags" defaultValue={c?.tags.join(', ')} className="field" /></label>
        <label><span className="label">Deal value (₹)</span><input name="deal" type="number" min={0} defaultValue={c?.deal_value ?? ''} className="field" /></label>
        <label className="sm:col-span-2"><span className="label">Notes</span><textarea name="notes" rows={3} defaultValue={c?.notes ?? ''} className="field" /></label>
        <label className="flex items-center gap-2 sm:col-span-2"><input name="opted_in" type="checkbox" defaultChecked={c?.opted_in ?? true} />Opted in to marketing messages</label>
        <div className="flex justify-between gap-2 sm:col-span-2">
          {c ? <Button type="button" variant="ghost" className="text-rose" onClick={async () => { await db.remove('contacts', c.id); toast('Contact deleted'); onClose() }}>Delete</Button> : <span />}
          <Button>{c ? 'Save contact' : 'Add contact'}</Button>
        </div>
      </form>
    </Modal>
  )
}
