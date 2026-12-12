import clsx from 'clsx'
import { Copy, Eye, KeyRound, Plus, Trash, Webhook } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { connectIntegration, createApiKey, disconnectIntegration, integrationInfo, testWebhook, type ConnectResult } from '../../lib/actions'
import { timeAgo } from '../../lib/format'
import { db, useTable } from '../../lib/store'
import type { Integration } from '../../lib/types'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Toggle, useToast } from '../../components/ui'

const cats: [Integration['category'] | 'all', string][] = [['all', 'All'], ['ecommerce', 'E-commerce'], ['crm', 'CRM'], ['marketplace', 'Lead sources'], ['payments', 'Payments'], ['automation', 'Automation'], ['productivity', 'Productivity'], ['ads', 'Ads and channels']]

type Field = { name: string; label: string; secret?: boolean; setting?: boolean; placeholder?: string; optional?: boolean; options?: string[] }
const SETUP: Record<string, { fields: Field[]; steps: ReactNode }> = {
  shopify: {
    fields: [{ name: 'webhook_secret', label: 'Webhook signing key', secret: true, placeholder: 'Shown under the webhooks list in Shopify' }],
    steps: <>In Shopify admin open Settings, Notifications, Webhooks. Create webhooks in JSON format pointing to the URL below for: Order creation, Order update, Order cancellation, Order fulfilment, Checkout creation, Checkout update, Product creation and Product update. Copy the signing key shown there into this form.</>,
  },
  woocommerce: {
    fields: [{ name: 'webhook_secret', label: 'Webhook secret', secret: true, placeholder: 'Any long random text' }],
    steps: <>In WordPress open WooCommerce, Settings, Advanced, Webhooks. Add webhooks for Order created, Order updated, Product created and Product updated with the URL below and the same secret you enter here.</>,
  },
  razorpay: {
    fields: [{ name: 'key_id', label: 'Key ID', placeholder: 'rzp_live_…' }, { name: 'key_secret', label: 'Key secret', secret: true }, { name: 'webhook_secret', label: 'Webhook secret', secret: true, placeholder: 'Any long random text' }],
    steps: <>Create API keys in the Razorpay dashboard under Account and Settings, API keys. Then add a webhook with the URL below, the same webhook secret, and the events payment_link.paid, payment_link.expired and payment_link.cancelled.</>,
  },
  google_sheets: {
    fields: [{ name: 'script_url', label: 'Apps Script web app URL', placeholder: 'https://script.google.com/macros/s/…/exec' }, { name: 'shared_secret', label: 'Shared secret (optional)', secret: true, optional: true }],
    steps: <>Open your sheet, choose Extensions, Apps Script, paste the code below, then Deploy as a web app that anyone can access. New contacts and form answers are added as rows. To send messages from a sheet, use a broadcast or a Google Sheet automation instead; those only need the sheet’s share link.
      <pre tabIndex={0} className="mt-2 overflow-x-auto rounded-lg bg-ink p-3 text-[12px] text-white/90"><code>{`function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(d.row.sheet) || ss.insertSheet(d.row.sheet);
  var keys = Object.keys(d.row).filter(function (k) { return k !== 'sheet'; });
  if (sh.getLastRow() === 0) sh.appendRow(keys);
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(head.map(function (h) { return d.row[h] || ''; }));
  return ContentService.createTextOutput('ok');
}`}</code></pre></>,
  },
  zoho_crm: {
    fields: [{ name: 'client_id', label: 'Client ID' }, { name: 'client_secret', label: 'Client secret', secret: true }, { name: 'refresh_token', label: 'Refresh token', secret: true }, { name: 'dc', label: 'Data centre', setting: true, options: ['in', 'com', 'eu', 'com.au'] }],
    steps: <>In the Zoho API console create a Self Client, generate a code with scope ZohoCRM.modules.leads.ALL, exchange it for a refresh token and paste the three values here. New and updated contacts are pushed to Zoho as Leads.</>,
  },
  hubspot: {
    fields: [{ name: 'token', label: 'Private app access token', secret: true, placeholder: 'pat-na1-…' }],
    steps: <>In HubSpot open Settings, Integrations, Private apps. Create an app with the crm.objects.contacts.read and crm.objects.contacts.write scopes and paste its access token. Contacts are synced both on creation and when their stage changes.</>,
  },
  indiamart: {
    fields: [{ name: 'crm_key', label: 'IndiaMART CRM key', secret: true }],
    steps: <>Generate the CRM key in IndiaMART Lead Manager under Import/Export Leads, Push API. WhatsWins pulls new enquiries every 10 minutes and runs your New lead welcome automation.</>,
  },
  meta_capi: {
    fields: [{ name: 'dataset_id', label: 'Dataset (pixel) ID', setting: true }, { name: 'token', label: 'Conversions API access token', secret: true }],
    steps: <>In Meta Events Manager open your dataset, Settings, and generate a Conversions API token. Paid WhatsApp orders are then sent to Meta as Purchase events, linked to the ad click when the chat started from a Click-to-WhatsApp ad.</>,
  },
  instagram: {
    fields: [{ name: 'page_id', label: 'Facebook Page ID', setting: true }, { name: 'ig_user_id', label: 'Instagram business account ID', setting: true }, { name: 'page_token', label: 'Page access token', secret: true }],
    steps: <>Your Instagram professional account must be linked to a Facebook Page, and your Meta app needs the instagram_manage_messages permission. DMs then appear in the inbox and replies go back to Instagram.</>,
  },
  justdial: { fields: [], steps: <>Connect to get a private lead URL. Paste it as the lead delivery URL in your Justdial account, or ask your Justdial manager to push leads to it.</> },
  tradeindia: { fields: [], steps: <>Connect to get a private lead URL and paste it into TradeIndia’s lead push settings.</> },
  zapier: { fields: [], steps: <>Connect to get a lead URL for a “Webhooks by Zapier” action. To send messages from Zapier, create an API key under API and webhooks and use the WhatsWins API URL below.</> },
  pabbly: { fields: [], steps: <>Connect to get a lead URL for Pabbly Connect’s API module. Use an API key from API and webhooks to send messages.</> },
}

export function AppIntegrations() {
  const toast = useToast()
  const { rows } = useTable('integrations')
  const [cat, setCat] = useState<(typeof cats)[number][0]>('all')
  const [open, setOpen] = useState<Integration | null>(null)
  const list = rows.filter((r) => cat === 'all' || r.category === cat)
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Integrations" sub="Connect your store, payments, CRM and lead sources so messages go out on their own." />
      <div className="mb-5 flex flex-wrap gap-2">{cats.map(([v, l]) => <button key={v} onClick={() => setCat(v)} aria-pressed={cat === v} className={clsx('rounded-full border px-3.5 py-1.5 text-[15px] font-medium', cat === v ? 'border-forest bg-forest text-white' : 'border-line bg-white')}>{l}</button>)}</div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((i) => (
          <Panel key={i.id} className="flex flex-col p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-mist text-lg font-extrabold text-forest">{i.name[0]}</span>
              <div className="flex-1"><h2 className="font-bold">{i.name}</h2>{i.connected && <Badge tone="green">Connected</Badge>}</div>
            </div>
            <p className="mt-3 flex-1 text-ink-2">{i.description}</p>
            {i.settings?.last_error && <p className="mt-2 text-sm text-rose">{String(i.settings.last_error)}</p>}
            <div className="mt-4 flex gap-2">
              <Button size="sm" className="flex-1" variant={i.connected ? 'outline' : 'primary'} onClick={() => setOpen(i)}>{i.connected ? 'Settings' : 'Connect'}</Button>
              {i.connected && <Button size="sm" variant="ghost" onClick={async () => { try { await disconnectIntegration(i.key, i.id); toast(`${i.name} disconnected`) } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error') } }}>Disconnect</Button>}
            </div>
          </Panel>
        ))}
      </div>
      {open && <ConnectModal integ={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function CopyField({ label, value }: { label: string; value: string }) {
  const toast = useToast()
  return (
    <div>
      <div className="label">{label}</div>
      <div className="flex gap-2"><input readOnly aria-label="Value to copy" value={value} className="field font-mono text-sm" onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" variant="outline" onClick={() => navigator.clipboard?.writeText(value).then(() => toast('Copied'), () => toast('Select the text and copy it', 'error'))}><Copy size={16} />Copy</Button></div>
    </div>
  )
}

function ConnectModal({ integ, onClose }: { integ: Integration; onClose: () => void }) {
  const toast = useToast()
  const setup = SETUP[integ.key] ?? { fields: [{ name: 'api_key', label: 'API key', secret: true }], steps: null }
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ConnectResult | null>(null)
  useEffect(() => { if (integ.connected) integrationInfo(integ.key).then(setResult).catch(() => {}) }, [integ.connected, integ.key])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const credentials: Record<string, string> = {}, settings: Record<string, string> = {}
    for (const fl of setup.fields) if (f[fl.name]) (fl.setting ? settings : credentials)[fl.name] = f[fl.name].trim()
    setBusy(true)
    try { const r = await connectIntegration(integ.key, credentials, settings); setResult(r); toast(`${integ.name} connected`) }
    catch (x) { toast(x instanceof Error ? x.message : 'Could not connect', 'error') }
    finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={integ.connected ? `${integ.name} settings` : `Connect ${integ.name}`} wide>
      <div className="space-y-4">
        {setup.steps && <div className="rounded-xl bg-mist px-4 py-3 text-[15px] text-ink-2">{setup.steps}</div>}
        {result?.webhook_url && <CopyField label="URL to paste in the other app" value={result.webhook_url} />}
        {result?.api_url && <CopyField label="WhatsWins API URL" value={result.api_url} />}
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          {setup.fields.map((fl) => (
            <label key={fl.name} className={clsx(setup.fields.length === 1 && 'sm:col-span-2')}><span className="label">{fl.label}</span>
              {fl.options ? <select name={fl.name} className="field" defaultValue={integ.settings?.[fl.name] ?? fl.options[0]}>{fl.options.map((o) => <option key={o}>{o}</option>)}</select>
                : <input name={fl.name} type={fl.secret ? 'password' : 'text'} required={!fl.optional && !integ.connected} defaultValue={fl.setting ? integ.settings?.[fl.name] ?? '' : ''} placeholder={integ.connected && fl.secret ? 'Saved. Enter a new value to replace it' : fl.placeholder} autoComplete="off" className="field" />}
            </label>
          ))}
          <div className="sm:col-span-2"><Button disabled={busy} className="w-full">{busy ? 'Checking…' : integ.connected ? 'Save changes' : `Connect ${integ.name}`}</Button></div>
        </form>
        <p className="text-[13px] text-ink-3">Keys are stored encrypted in Supabase Vault and are never shown again in the browser.</p>
      </div>
    </Modal>
  )
}

const EVENTS = ['message.received', 'message.status', 'contact.created', 'contact.updated', 'form.submitted', 'order.created', 'order.updated', 'template.status']

export function DevelopersSettings() {
  const toast = useToast()
  const { rows: keys } = useTable('api_keys')
  const { rows: hooks } = useTable('webhook_endpoints')
  const [newKey, setNewKey] = useState<string | null>(null)
  const [hookOpen, setHookOpen] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const base = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://<project>.supabase.co'}/functions/v1/whatswins/api/v1`
  async function createKey(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    try { setNewKey(await createApiKey(String(new FormData(form).get('name')))); form.reset() }
    catch (x) { toast(x instanceof Error ? x.message : 'Could not create key', 'error') }
  }
  async function addHook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    await db.insert('webhook_endpoints', { url: String(f.get('url')), events: EVENTS.filter((ev) => f.get(ev)), active: true, last_status: null })
    toast('Webhook added'); setHookOpen(false)
  }
  return (
    <div className="mx-auto max-w-[1000px]">
      <PageHeader title="API and webhooks" sub="Send messages and OTPs from your own systems, and get events when customers reply." />
      <Panel className="p-5">
        <div className="flex items-center gap-2"><KeyRound size={18} /><h2 className="text-lg font-bold">API keys</h2></div>
        <div className="mt-3"><CopyField label="Base URL" value={base} /></div>
        {newKey && (
          <div className="mt-4 rounded-xl bg-bubble p-4">
            <p className="font-semibold text-forest">Copy this key now. You won’t see it again.</p>
            <div className="mt-2"><CopyField label="API key" value={newKey} /></div>
          </div>
        )}
        <ul className="mt-4 divide-y divide-line">
          {keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="flex-1"><div className="font-semibold">{k.name}</div><div className="font-mono text-sm text-ink-3">{k.prefix}••••••••</div></div>
              <div className="text-sm text-ink-3">{k.last_used_at ? `Used ${timeAgo(k.last_used_at)}` : 'Never used'}</div>
              <Button size="sm" variant="ghost" className="text-rose" onClick={async () => { await db.remove('api_keys', k.id); toast('Key revoked') }}>Revoke</Button>
            </li>
          ))}
        </ul>
        <form onSubmit={createKey} className="mt-3 flex flex-wrap gap-2"><input name="name" required placeholder="Key name, for example Website backend" className="field max-w-sm flex-1" /><Button><Plus size={16} />Create key</Button></form>
        <pre tabIndex={0} className="mt-4 overflow-x-auto rounded-xl bg-ink p-4 text-[13px] text-white/90"><code>{`curl -X POST ${base}/messages \\
  -H "Authorization: Bearer ww_live_..." -H "Content-Type: application/json" \\
  -d '{"to":"+919000011203","template":"order_confirmation","variables":["Sowmya","#1046","7,899"]}'

# also: GET/POST /contacts, GET /messages/{id}, GET/POST /templates,
#       POST /campaigns, POST /otp/send, POST /otp/verify`}</code></pre>
      </Panel>

      <Panel className="mt-6 p-5">
        <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2"><Webhook size={18} /><h2 className="text-lg font-bold">Webhooks</h2></div><Button size="sm" onClick={() => setHookOpen(true)}><Plus size={14} />Add endpoint</Button></div>
        {!hooks.length ? <div className="mt-4"><EmptyState icon={<Webhook />} title="No webhook endpoints" body="Add an HTTPS URL to get events like incoming messages and read receipts." /></div> : (
          <ul className="mt-4 divide-y divide-line">
            {hooks.map((h) => (
              <li key={h.id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1"><div className="truncate font-mono text-sm font-semibold">{h.url}</div><div className="mt-1 flex flex-wrap gap-1">{h.events.map((e) => <span key={e} className="rounded bg-mist px-1.5 text-[12px]">{e}</span>)}</div></div>
                  {h.last_status != null && <Badge tone={h.last_status && h.last_status < 300 ? 'green' : 'red'}>{h.last_status ? `Last: ${h.last_status}` : 'Unreachable'}</Badge>}
                  <Toggle label="Endpoint active" checked={h.active} onChange={(v) => db.update('webhook_endpoints', h.id, { active: v })} />
                  <Button size="sm" variant="outline" onClick={async () => { try { const r = await testWebhook(h.id); toast(r.error ? `Test failed: ${r.error}` : `Test delivered (${r.status})`, r.error ? 'error' : 'ok') } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error') } }}>Send test</Button>
                  <button onClick={() => setShown(shown === h.id ? null : h.id)} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Show signing secret"><Eye size={16} /></button>
                  <button onClick={() => db.remove('webhook_endpoints', h.id)} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Delete endpoint"><Trash size={16} /></button>
                </div>
                {shown === h.id && h.secret && <div className="mt-2"><CopyField label="Signing secret" value={h.secret} /></div>}
                {h.last_error && <p className="mt-1 text-sm text-rose">{h.last_error}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-ink-3">Each request carries <code>X-WhatsWins-Signature: sha256=…</code>, an HMAC-SHA256 of the raw body using the endpoint’s signing secret. Failed deliveries retry with growing gaps for about 24 hours.</p>
      </Panel>
      {hookOpen && (
        <Modal open onClose={() => setHookOpen(false)} title="Add webhook endpoint">
          <form onSubmit={addHook} className="space-y-4">
            <label className="block"><span className="label">Endpoint URL</span><input name="url" type="url" required pattern="https://.*" placeholder="https://" className="field" /></label>
            <fieldset><legend className="label">Events</legend><div className="grid gap-2 sm:grid-cols-2">{EVENTS.map((ev) => <label key={ev} className="flex items-center gap-2 text-[15px]"><input type="checkbox" name={ev} defaultChecked={ev.startsWith('message')} /><code>{ev}</code></label>)}</div></fieldset>
            <Button className="w-full">Add endpoint</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
