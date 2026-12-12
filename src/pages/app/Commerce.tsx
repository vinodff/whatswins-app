import clsx from 'clsx'
import { Copy, Link as LinkIcon, Package, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { dateTime, inr } from '../../lib/format'
import { db, useTable } from '../../lib/store'
import { createPaymentLink } from '../../lib/actions'
import type { Order, Product } from '../../lib/types'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Tabs, Toggle, useToast } from '../../components/ui'

const orderTone = { pending: 'amber', paid: 'blue', shipped: 'blue', delivered: 'green', cancelled: 'grey' } as const

export default function Commerce() {
  const toast = useToast()
  const { rows: products } = useTable('products')
  const { rows: orders } = useTable('orders')
  const { rows: contacts } = useTable('contacts')
  const [tab, setTab] = useState<'orders' | 'catalog'>('orders')
  const [edit, setEdit] = useState<Product | 'new' | null>(null)
  const [link, setLink] = useState(false)
  const paid = orders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled')
  const name = (id: string) => contacts.find((c) => c.id === id)?.name ?? 'Unknown'

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Catalog and orders" sub="Products customers can browse in WhatsApp, orders from the chat and your store, and payment links."
        actions={<><Button variant="outline" onClick={() => setLink(true)}><LinkIcon size={16} />Payment link</Button><Button onClick={() => setEdit('new')}><Plus size={16} />Add product</Button></>} />
      <Panel className="mb-6 grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x">
        {[['Orders', String(orders.length)], ['Paid revenue', inr(paid.reduce((a, o) => a + o.total, 0))], ['Awaiting payment', inr(orders.filter((o) => o.status === 'pending').reduce((a, o) => a + o.total, 0))], ['Products live', `${products.filter((p) => p.active).length} of ${products.length}`]].map(([l, v]) => (
          <div key={l} className="px-5 py-4"><div className="text-sm text-ink-3">{l}</div><div className="mt-1 text-2xl font-extrabold tabular-nums">{v}</div></div>
        ))}
      </Panel>
      <Tabs className="mb-4" value={tab} onChange={setTab} items={[{ value: 'orders', label: 'Orders' }, { value: 'catalog', label: 'Catalog' }]} />
      {tab === 'orders' ? (
        <Panel className="overflow-hidden"><div className="scroll-x">
          <table className="w-full min-w-[760px] text-left text-[15px]">
            <thead className="border-b border-line bg-mist text-sm text-ink-2"><tr><th className="px-4 py-3 font-medium">Order</th><th className="py-3 pr-3 font-medium">Customer</th><th className="py-3 pr-3 font-medium">Items</th><th className="py-3 pr-3 font-medium">Source</th><th className="py-3 pr-3 text-right font-medium">Total</th><th className="py-3 pr-3 font-medium">Status</th><th className="py-3 pr-4 font-medium">Placed</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id} className="border-b border-line">
                <td className="px-4 py-3 font-semibold">#{o.id.replace(/^o/, '')}</td>
                <td className="py-3 pr-3">{name(o.contact_id)}</td>
                <td className="py-3 pr-3 text-ink-2">{o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</td>
                <td className="py-3 pr-3 text-ink-2">{({ whatsapp_catalog: 'WhatsApp catalog', payment_link: 'Payment link', shopify: 'Shopify', woocommerce: 'WooCommerce' })[o.channel]}</td>
                <td className="py-3 pr-3 text-right font-semibold tabular-nums">{inr(o.total)}</td>
                <td className="py-3 pr-3">
                  <select aria-label={`Status for order ${o.id}`} value={o.status} onChange={(e) => { db.update('orders', o.id, { status: e.target.value as Order['status'] }); toast(`Order marked ${e.target.value}. Customer notified on WhatsApp.`) }} className={clsx('rounded-full border-0 px-2 py-1 text-[13px] font-medium capitalize', { amber: 'bg-[#fdf1d6]', blue: 'bg-tick-soft', green: 'bg-bubble', grey: 'bg-mist' }[orderTone[o.status]])}>
                    {(['pending', 'paid', 'shipped', 'delivered', 'cancelled'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="whitespace-nowrap py-3 pr-4 text-ink-3">{dateTime(o.created_at)}</td>
              </tr>
            ))}</tbody>
          </table>
          {!orders.length && <p className="p-8 text-center text-ink-3">Orders from your WhatsApp catalog and payment links show up here.</p>}
        </div></Panel>
      ) : !products.length ? <EmptyState icon={<Package />} title="Your catalog is empty" body="Add products here or sync them from Shopify or WooCommerce in Integrations." action={<Button onClick={() => setEdit('new')}>Add product</Button>} /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <Panel key={p.id} className="overflow-hidden">
              <button onClick={() => setEdit(p)} className="block w-full text-left">
                <div className="aspect-[4/3]" style={{ background: `linear-gradient(160deg, ${p.color}, ${p.color}cc 55%, #e9c46a)` }} />
                <div className="p-4">
                  <div className="font-semibold leading-snug">{p.name}</div>
                  <div className="mt-1 flex items-baseline gap-2"><b className="tabular-nums">{inr(p.price)}</b>{p.compare_at && <s className="text-sm text-ink-3">{inr(p.compare_at)}</s>}</div>
                  <div className="mt-2 flex items-center justify-between text-sm"><span className="text-ink-3">{p.sku}</span><Badge tone={p.stock === 0 ? 'red' : p.stock < 10 ? 'amber' : 'green'}>{p.stock === 0 ? 'Out of stock' : `${p.stock} in stock`}</Badge></div>
                </div>
              </button>
            </Panel>
          ))}
        </div>
      )}
      {edit && <ProductModal p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {link && <PayLinkModal onClose={() => setLink(false)} />}
    </div>
  )
}

function ProductModal({ p, onClose }: { p: Product | null; onClose: () => void }) {
  const toast = useToast()
  const [active, setActive] = useState(p?.active ?? true)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const row = { name: f.name, sku: f.sku, price: Number(f.price), compare_at: f.compare_at ? Number(f.compare_at) : null, stock: Number(f.stock), category: f.category, description: f.description, active, color: f.color, image_url: f.image_url?.trim() || null }
    if (p) await db.update('products', p.id, row); else await db.insert('products', row)
    toast(p ? 'Product saved' : 'Product added'); onClose()
  }
  return (
    <Modal open onClose={onClose} title={p ? p.name : 'Add product'}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="label">Product name</span><input name="name" required defaultValue={p?.name} className="field" /></label>
        <label><span className="label">Price (₹)</span><input name="price" type="number" min={0} required defaultValue={p?.price} className="field" /></label>
        <label><span className="label">Compare-at price (₹)</span><input name="compare_at" type="number" min={0} defaultValue={p?.compare_at ?? ''} className="field" /></label>
        <label><span className="label">SKU</span><input name="sku" required defaultValue={p?.sku} className="field" /></label>
        <label><span className="label">Stock</span><input name="stock" type="number" min={0} required defaultValue={p?.stock ?? 10} className="field" /></label>
        <label><span className="label">Category</span><input name="category" defaultValue={p?.category ?? 'Silk'} className="field" /></label>
        <label><span className="label">Swatch colour</span><input name="color" type="color" defaultValue={p?.color ?? '#7a1f2b'} className="field h-11 p-1" /></label>
        <label className="sm:col-span-2"><span className="label">Description</span><textarea name="description" rows={2} defaultValue={p?.description} className="field" /></label>
        <label className="sm:col-span-2"><span className="label">Photo link (https, optional). Your team and the AI agent send this photo on WhatsApp.</span><input name="image_url" type="url" pattern="https://.*" defaultValue={p?.image_url ?? ''} className="field" placeholder="https://yourstore.com/images/product.jpg" /></label>
        <label className="flex items-center gap-3 sm:col-span-2"><Toggle label="Show in WhatsApp catalog" checked={active} onChange={setActive} />Show in WhatsApp catalog</label>
        <div className="flex justify-between sm:col-span-2">{p ? <Button type="button" variant="ghost" className="text-rose" onClick={async () => { await db.remove('products', p.id); onClose() }}>Delete</Button> : <span />}<Button>{p ? 'Save product' : 'Add product'}</Button></div>
      </form>
    </Modal>
  )
}

function PayLinkModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const { rows: contacts } = useTable('contacts')
  const [made, setMade] = useState('')
  const [busy, setBusy] = useState(false)
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    try {
      const r = await createPaymentLink({ contact_id: f.contact, amount: Number(f.amount), description: f.note || 'Payment', send: f.send === 'on' })
      setMade(r.url)
      toast(r.sent ? 'Payment link sent in the chat' : r.warning ? `Link created. Not sent: ${r.warning}` : 'Payment link created', r.warning ? 'error' : 'ok')
    } catch (x) { toast(x instanceof Error ? x.message : 'Could not create the link', 'error') }
    finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Create a payment link">
      {made ? (
        <div className="space-y-3">
          <p>The order is marked paid automatically when Razorpay confirms the payment.</p>
          <div className="flex gap-2"><input readOnly aria-label="Payment link" value={made} className="field" /><Button type="button" variant="outline" onClick={() => navigator.clipboard?.writeText(made).then(() => toast('Link copied'), () => toast('Copy not allowed here', 'error'))}><Copy size={16} />Copy</Button></div>
        </div>
      ) : (
        <form onSubmit={create} className="space-y-4">
          <label className="block"><span className="label">Customer</span><select name="contact" className="field" required>{contacts.filter((c) => !c.phone.startsWith('ig:')).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}</select></label>
          <label className="block"><span className="label">Amount (₹)</span><input name="amount" type="number" min={1} step="0.01" required className="field" /></label>
          <label className="block"><span className="label">What it’s for</span><input name="note" className="field" placeholder="Advance for bridal saree" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="send" defaultChecked />Send it in the customer’s WhatsApp chat</label>
          <Button className="w-full" disabled={busy}>{busy ? 'Creating…' : 'Create link'}</Button>
          <p className="text-[13px] text-ink-3">Uses your Razorpay account (Integrations). Unpaid links get your follow-up reminders.</p>
        </form>
      )}
    </Modal>
  )
}
