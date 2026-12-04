import { AlertTriangle, CalendarClock, Hand, KeyRound, Moon, PackageCheck, Plus, ShoppingCart, Sheet, Tag, Timer, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { num } from '../../lib/format'
import { db, useTable } from '../../lib/store'
import type { Automation } from '../../lib/types'
import { Badge, Button, Modal, PageHeader, Panel, Toggle, useToast } from '../../components/ui'

type Kind = Automation['kind']
const kinds: Record<Kind, { label: string; icon: typeof Timer; help: string; vars: string }> = {
  welcome: { label: 'Welcome message', icon: Hand, help: 'First reply to a brand-new contact', vars: '{{first_name}}' },
  away: { label: 'Away message', icon: Moon, help: 'Reply outside business hours, once per 12 hours', vars: '{{first_name}}' },
  keyword: { label: 'Keyword reply', icon: KeyRound, help: 'When a message contains a word', vars: '{{first_name}}' },
  follow_up: { label: 'Unpaid order follow-up', icon: Timer, help: 'Reminders after a payment link is sent', vars: '{{first_name}}, {{order_total}}, {{order_number}}, {{payment_link}}' },
  abandoned_cart: { label: 'Abandoned cart', icon: ShoppingCart, help: 'From Shopify checkouts left unpaid', vars: '{{first_name}}, {{cart_items}}, {{cart_url}}' },
  order_update: { label: 'Order status update', icon: PackageCheck, help: 'When an order is paid, shipped or delivered', vars: '{{first_name}}, {{order_number}}, {{order_total}}, {{order_status}}' },
  new_lead: { label: 'New lead welcome', icon: UserPlus, help: 'Leads from IndiaMART, Justdial, the website or API', vars: '{{first_name}}' },
  sheet_row: { label: 'Google Sheet row', icon: Sheet, help: 'When a row with a phone column is added', vars: '{{first_name}} and any column, like {{city}}' },
  form_submitted: { label: 'Form submitted', icon: CalendarClock, help: 'After a WhatsApp Form answer', vars: '{{first_name}}' },
  tag_added: { label: 'Tag added', icon: Tag, help: 'When a contact gets a tag', vars: '{{first_name}}' },
}
// text replies only work inside the 24-hour window; these run when the customer just wrote to you
const textOk: Kind[] = ['welcome', 'away', 'keyword', 'form_submitted', 'tag_added']
const DEFAULT_VARS: Partial<Record<Kind, Record<string, string>>> = {
  follow_up: { '1': '{{first_name}}', '2': '{{order_total}}', '3': '{{order_number}}' },
  abandoned_cart: { '1': '{{first_name}}', '2': '{{cart_items}}' },
  order_update: { '1': '{{first_name}}', '2': '{{order_number}}', '3': '{{order_total}}' },
}

export default function Automations() {
  const toast = useToast()
  const { rows } = useTable('automations')
  const [edit, setEdit] = useState<Automation | Kind | null>(null)
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Auto follow-ups" sub="Messages that go out on their own. Anything sent later than 24 hours after the customer’s last message must use an approved template." />
      <Panel className="divide-y divide-line">
        {rows.map((a) => {
          const K = kinds[a.kind] ?? kinds.keyword
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-bubble text-forest"><K.icon size={18} /></span>
              <button onClick={() => setEdit(a)} className="min-w-0 flex-1 text-left">
                <div className="font-bold hover:underline">{a.name}</div>
                <div className="text-ink-2">{a.description || K.help}</div>
                {a.config.last_error && <div className="mt-1 flex items-center gap-1 text-sm text-rose"><AlertTriangle size={14} />{String(a.config.last_error)}</div>}
              </button>
              <Badge tone="grey">{a.config.template ? `Template: ${a.config.template}` : 'Text reply'}</Badge>
              <div className="text-right text-sm"><div className="font-bold tabular-nums">{num(a.runs)}</div><div className="text-ink-3">runs</div></div>
              <Toggle label={`Turn ${a.name} ${a.active ? 'off' : 'on'}`} checked={a.active} onChange={(v) => { db.update('automations', a.id, { active: v }); toast(v ? `${a.name} is on` : `${a.name} is off`) }} />
            </div>
          )
        })}
        {!rows.length && <p className="p-6 text-ink-3">No automations yet. Add one below.</p>}
      </Panel>
      <h2 className="mb-3 mt-8 text-lg font-bold">Add an automation</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(kinds) as Kind[]).map((k) => {
          const K = kinds[k]
          return (
            <button key={k} onClick={() => setEdit(k)} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-left hover:border-ink-3">
              <K.icon size={20} className="mt-0.5 shrink-0 text-leaf" /><span><span className="block font-semibold">{K.label}</span><span className="text-sm text-ink-3">{K.help}</span></span>
              <Plus size={16} className="ml-auto shrink-0 text-ink-3" />
            </button>
          )
        })}
      </div>
      {edit && <Editor value={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function Editor({ value, onClose }: { value: Automation | Kind; onClose: () => void }) {
  const toast = useToast()
  const { rows: templates } = useTable('templates')
  const { rows: forms } = useTable('forms')
  const { rows: flows } = useTable('flows')
  const existing = typeof value === 'string' ? null : value
  const kind: Kind = existing?.kind ?? (value as Kind)
  const K = kinds[kind]
  const cfg = existing?.config ?? {}
  const [mode, setMode] = useState<'template' | 'message' | 'flow'>(cfg.flow ? 'flow' : cfg.template || !textOk.includes(kind) ? 'template' : 'message')
  const [tpl, setTpl] = useState<string>(cfg.template ?? '')
  const chosen = templates.find((t) => t.name === tpl)
  const nVars = chosen ? [...new Set([...chosen.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))] : []
  const approved = templates.filter((t) => t.status === 'approved')

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const config: Record<string, any> = { ...(existing?.config ?? {}) }
    delete config.template; delete config.message; delete config.flow; delete config.variables
    if (mode === 'template') {
      if (!f.template) { toast('Choose an approved template', 'error'); return }
      config.template = f.template
      config.variables = Object.fromEntries(nVars.map((k) => [k, f[`var_${k}`] || '']))
    } else if (mode === 'flow') config.flow = f.flow
    else config.message = f.message
    for (const k of ['keyword', 'tag', 'on_status', 'form_id', 'sheet_url']) if (k in f) config[k] = f[k]
    for (const k of ['delay_hours', 'repeat', 'repeat_hours']) if (f[k] !== undefined && f[k] !== '') config[k] = Number(f[k])
    if (kind === 'sheet_row' && f.sheet_url !== cfg.sheet_url) delete config.rows_seen
    const row = { name: f.name, description: f.description, config }
    if (existing) await db.update('automations', existing.id, row)
    else await db.insert('automations', { ...row, kind, active: true, runs: 0 })
    toast(existing ? 'Automation saved' : 'Automation is on'); onClose()
  }

  return (
    <Modal open onClose={onClose} title={existing ? existing.name : K.label} wide>
      <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
        <label className="md:col-span-2"><span className="label">Name</span><input name="name" required defaultValue={existing?.name ?? K.label} className="field" /></label>
        {kind === 'keyword' && <label className="md:col-span-2"><span className="label">Keywords, comma separated</span><input name="keyword" required defaultValue={cfg.keyword ?? ''} className="field" placeholder="price, rate, cost" /></label>}
        {kind === 'tag_added' && <label><span className="label">When this tag is added</span><input name="tag" required defaultValue={cfg.tag ?? ''} className="field" placeholder="VIP" /></label>}
        {kind === 'order_update' && <label><span className="label">When the order becomes</span><select name="on_status" defaultValue={cfg.on_status ?? 'paid'} className="field">{['paid', 'shipped', 'delivered', 'cancelled'].map((s) => <option key={s}>{s}</option>)}<option value="">Any change</option></select></label>}
        {kind === 'form_submitted' && <label><span className="label">Form</span><select name="form_id" defaultValue={cfg.form_id ?? ''} className="field"><option value="">Any form</option>{forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
        {kind === 'sheet_row' && <label className="md:col-span-2"><span className="label">Google Sheet link (shared as “Anyone with the link can view”, with a phone column)</span><input name="sheet_url" type="url" required defaultValue={cfg.sheet_url ?? ''} className="field" placeholder="https://docs.google.com/spreadsheets/d/..." /><span className="mt-1 block text-[13px] text-ink-3">Checked every 5 minutes. Rows already in the sheet when you save are skipped.</span></label>}
        {['follow_up', 'abandoned_cart', 'order_update', 'new_lead', 'tag_added'].includes(kind) && <label><span className="label">Wait before sending (hours)</span><input name="delay_hours" type="number" min={0} step={0.5} defaultValue={cfg.delay_hours ?? (kind === 'abandoned_cart' ? 1 : kind === 'follow_up' ? 2 : 0)} className="field" /></label>}
        {kind === 'follow_up' && <>
          <label><span className="label">Number of reminders</span><input name="repeat" type="number" min={1} max={5} defaultValue={cfg.repeat ?? 2} className="field" /></label>
          <label><span className="label">Hours between reminders</span><input name="repeat_hours" type="number" min={1} defaultValue={cfg.repeat_hours ?? 24} className="field" /></label>
        </>}
        <fieldset className="md:col-span-2">
          <legend className="label">What to send</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMode('template')} aria-pressed={mode === 'template'} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${mode === 'template' ? 'border-forest bg-forest text-white' : 'border-line'}`}>Approved template</button>
            {textOk.includes(kind) && <button type="button" onClick={() => setMode('message')} aria-pressed={mode === 'message'} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${mode === 'message' ? 'border-forest bg-forest text-white' : 'border-line'}`}>Text reply</button>}
            {kind === 'welcome' && <button type="button" onClick={() => setMode('flow')} aria-pressed={mode === 'flow'} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${mode === 'flow' ? 'border-forest bg-forest text-white' : 'border-line'}`}>Start a chatbot</button>}
          </div>
        </fieldset>
        {mode === 'template' && <>
          <label className="md:col-span-2"><span className="label">Template</span>
            <select name="template" value={tpl} onChange={(e) => setTpl(e.target.value)} className="field"><option value="">Choose an approved template</option>{approved.map((t) => <option key={t.id} value={t.name}>{t.name} ({t.category})</option>)}</select>
          </label>
          {chosen && <p className="rounded-xl bg-mist px-3 py-2 text-[15px] md:col-span-2">{chosen.body}</p>}
          {nVars.map((k) => <label key={k}><span className="label">Fill {`{{${k}}}`} with</span><input name={`var_${k}`} key={`${tpl}-${k}`} defaultValue={cfg.variables?.[k] ?? DEFAULT_VARS[kind]?.[k] ?? (k === '1' ? '{{first_name}}' : '')} className="field" /></label>)}
        </>}
        {mode === 'message' && <label className="md:col-span-2"><span className="label">Message</span><textarea name="message" rows={3} required defaultValue={cfg.message ?? ''} className="field" /></label>}
        {mode === 'flow' && <label className="md:col-span-2"><span className="label">Chatbot</span><select name="flow" defaultValue={cfg.flow ?? ''} className="field">{flows.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
        <p className="text-[13px] text-ink-3 md:col-span-2">You can use {K.vars}.</p>
        <label className="md:col-span-2"><span className="label">Description (optional)</span><input name="description" defaultValue={existing?.description ?? ''} className="field" placeholder={K.help} /></label>
        <div className="flex justify-between gap-2 md:col-span-2">
          {existing ? <Button type="button" variant="ghost" className="text-rose" onClick={async () => { await db.remove('automations', existing.id); toast('Automation deleted'); onClose() }}>Delete</Button> : <span />}
          <Button>{existing ? 'Save automation' : 'Turn on automation'}</Button>
        </div>
      </form>
    </Modal>
  )
}
