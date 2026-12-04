import { ClipboardList, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { dateTime, timeAgo } from '../../lib/format'
import { db, uid, useTable } from '../../lib/store'
import { publishForm } from '../../lib/actions'
import type { FormField, WaForm } from '../../lib/types'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Tabs, useToast } from '../../components/ui'

const fieldTypes: FormField['type'][] = ['text', 'phone', 'email', 'number', 'select', 'date', 'textarea']

export default function Forms() {
  const { rows } = useTable('forms')
  const { rows: responses } = useTable('form_responses')
  const { rows: contacts } = useTable('contacts')
  const [edit, setEdit] = useState<WaForm | 'new' | null>(null)
  const [view, setView] = useState<WaForm | null>(null)
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="WhatsApp Forms" sub="Native forms that open inside WhatsApp. Use them for bookings, enquiries and feedback; answers save to the contact."
        actions={<Button onClick={() => setEdit('new')}><Plus size={16} />New form</Button>} />
      {!rows.length ? <EmptyState icon={<ClipboardList />} title="No forms yet" body="Build a form once and send it from a chatbot, a broadcast button or the inbox." action={<Button onClick={() => setEdit('new')}>New form</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((f) => (
            <Panel key={f.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-bold">{f.name}</h2><Badge tone={f.status === 'published' ? 'green' : 'grey'} className="capitalize">{f.status}</Badge></div>
              <p className="mt-1 flex-1 text-ink-2">{f.description}</p>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-sm">
                <div><dt className="text-ink-3">Fields</dt><dd className="font-bold">{f.fields.length}</dd></div>
                <div><dt className="text-ink-3">Responses</dt><dd className="font-bold tabular-nums">{f.responses}</dd></div>
                <div><dt className="text-ink-3">Sync</dt><dd className="truncate font-bold">{f.sync_to ?? 'None'}</dd></div>
              </dl>
              <div className="mt-4 flex gap-2"><Button size="sm" variant="outline" className="flex-1" onClick={() => setEdit(f)}>Edit</Button><Button size="sm" variant="outline" className="flex-1" onClick={() => setView(f)}>Responses</Button></div>
              <p className="mt-2 text-[13px] text-ink-3">Edited {timeAgo(f.updated_at)}</p>
            </Panel>
          ))}
        </div>
      )}
      {edit && <FormEditor initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {view && (
        <Modal open onClose={() => setView(null)} title={`${view.name}: responses`} wide>
          {responses.filter((r) => r.form_id === view.id).length ? (
            <div className="scroll-x"><table className="w-full min-w-[560px] text-left text-[15px]">
              <thead className="border-b border-line text-sm text-ink-2"><tr><th className="py-2 pr-3 font-medium">Contact</th>{view.fields.map((f) => <th key={f.id} className="py-2 pr-3 font-medium">{f.label}</th>)}<th className="py-2 font-medium">Received</th></tr></thead>
              <tbody>{responses.filter((r) => r.form_id === view.id).map((r) => (
                <tr key={r.id} className="border-b border-line"><td className="py-2 pr-3 font-semibold">{contacts.find((c) => c.id === r.contact_id)?.name ?? '–'}</td>{view.fields.map((f) => <td key={f.id} className="py-2 pr-3">{r.answers[f.label] || '–'}</td>)}<td className="whitespace-nowrap py-2 text-ink-3">{dateTime(r.created_at)}</td></tr>
              ))}</tbody>
            </table></div>
          ) : <p className="text-ink-3">No responses yet. Publish the form and send it from a chatbot or broadcast button.</p>}
        </Modal>
      )}
    </div>
  )
}

function FormEditor({ initial, onClose }: { initial: WaForm | null; onClose: () => void }) {
  const toast = useToast()
  const [f, setF] = useState<Omit<WaForm, 'id' | 'created_at'>>(() => initial ?? { name: 'New form', description: '', fields: [{ id: uid().slice(0, 6), label: 'Full name', type: 'text', required: true }], responses: 0, status: 'draft', sync_to: null, updated_at: new Date().toISOString() })
  const [tab, setTab] = useState<'build' | 'settings'>('build')
  const setField = (i: number, p: Partial<FormField>) => setF({ ...f, fields: f.fields.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  async function save(publish: boolean) {
    const row = { ...f, status: 'draft' as const, meta_flow_id: null, updated_at: new Date().toISOString() }
    try {
      const id = initial ? (await db.update('forms', initial.id, row), initial.id) : (await db.insert('forms', row)).id
      if (publish) { toast('Publishing to WhatsApp…'); await publishForm(id); toast('Form published. You can send it from the inbox or a chatbot.') }
      else toast('Form saved')
      onClose()
    } catch (x) { toast(x instanceof Error ? x.message : 'Could not publish', 'error') }
  }
  return (
    <Modal open onClose={onClose} wide title={initial ? `Edit ${initial.name}` : 'New form'}
      footer={<><Button variant="outline" onClick={() => save(false)}>Save draft</Button><Button onClick={() => save(true)}>Publish to WhatsApp</Button></>}>
      {initial?.status === 'published' && <p className="mb-3 rounded-xl bg-tick-soft px-3 py-2 text-sm text-[#1d5fae]">This form is live. Saving changes creates a new version that you need to publish again.</p>}
      <Tabs className="mb-4" value={tab} onChange={setTab} items={[{ value: 'build', label: 'Fields' }, { value: 'settings', label: 'Settings' }]} />
      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        {tab === 'build' ? (
          <div className="space-y-3">
            {f.fields.map((x, i) => (
              <div key={x.id} className="space-y-2 rounded-xl border border-line p-3">
                <div className="flex gap-2">
                  <input className="field flex-1 py-2" aria-label="Field label" value={x.label} onChange={(e) => setField(i, { label: e.target.value })} />
                  <select className="field w-32 py-2 capitalize" aria-label="Field type" value={x.type} onChange={(e) => setField(i, { type: e.target.value as FormField['type'], options: e.target.value === 'select' ? ['Option 1', 'Option 2'] : undefined })}>{fieldTypes.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                  <button onClick={() => setF({ ...f, fields: f.fields.filter((_, j) => j !== i) })} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Remove field"><X size={16} /></button>
                </div>
                {x.type === 'select' && <input className="field py-2 text-sm" aria-label="Options" value={x.options?.join(', ') ?? ''} onChange={(e) => setField(i, { options: e.target.value.split(',').map((o) => o.trim()) })} placeholder="Options, comma separated" />}
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={x.required} onChange={(e) => setField(i, { required: e.target.checked })} />Required</label>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setF({ ...f, fields: [...f.fields, { id: uid().slice(0, 6), label: 'New question', type: 'text', required: false }] })}><Plus size={14} />Add field</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block"><span className="label">Form name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="block"><span className="label">Description</span><textarea className="field" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
            <label className="block"><span className="label">Also send answers to</span>
              <select className="field" value={f.sync_to ?? ''} onChange={(e) => setF({ ...f, sync_to: e.target.value || null })}><option value="">Only save to the contact</option><option>Google Sheets</option><option>Zoho CRM</option><option>HubSpot</option><option>Webhook</option></select>
            </label>
          </div>
        )}
        <div>
          <div className="label">How customers see it</div>
          <div className="rounded-3xl border-8 border-ink bg-white p-4">
            <div className="mb-3 text-center font-bold">{f.name}</div>
            {f.fields.map((x) => (
              <div key={x.id} className="mb-3"><div className="text-[13px] text-ink-2">{x.label}{x.required && ' *'}</div><div className="mt-1 h-9 rounded-lg border border-line bg-mist/60 px-2 py-2 text-[13px] text-ink-3">{x.type === 'select' ? x.options?.[0] : x.type === 'date' ? 'Pick a date' : ''}</div></div>
            ))}
            <div className="rounded-full bg-leaf py-2 text-center text-sm font-semibold text-white">Submit</div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
