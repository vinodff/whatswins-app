import clsx from 'clsx'
import { Megaphone, Play, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { dateTime, fillVars, inr, META_RATES_INR, num, pct } from '../../lib/format'
import { db, getCurrentOrg, launchCampaign, useTable } from '../../lib/store'
import { addCsvRecipients } from '../../lib/actions'
import { supabase } from '../../lib/supabase'
import { normPhone, parseCsv } from '../../../supabase/functions/_shared/sheets'
import type { Campaign } from '../../lib/types'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Toggle, useToast } from '../../components/ui'
import { useWhatsApp } from '../../lib/whatsapp'
import { Preview } from './Templates'

const tone = { draft: 'grey', scheduled: 'blue', sending: 'amber', completed: 'green', failed: 'red', cancelled: 'grey' } as const
const awaitingSheet = (c: Campaign) => c.audience_type === 'sheet' && !c.stats.total && (c.status === 'draft' || c.status === 'scheduled' || c.status === 'sending')

export default function Broadcasts() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { rows, refresh } = useTable('campaigns')
  const { rows: templates } = useTable('templates')
  const { state } = useLocation()
  const open = params.get('new') === '1'
  const selected = params.get('audience') === 'selected' ? new Set<string>(Array.isArray(state?.contactIds) ? state.contactIds : []) : null
  const [busy, setBusy] = useState(false)
  const [detail, setDetail] = useState<Campaign | null>(null)
  const tName = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Deleted template'
  const live = detail ? rows.find((r) => r.id === detail.id) ?? detail : null

  async function changeCampaign(campaign: Campaign, cancel: boolean) {
    if (busy) return
    setBusy(true)
    try {
      if (cancel && supabase) {
        const { error } = await supabase.from('campaigns').update({ status: 'cancelled' })
          .eq('org_id', getCurrentOrg()).eq('id', campaign.id).in('status', ['scheduled', 'draft']).select('id').single()
        refresh()
        if (error) throw new Error('Could not cancel this broadcast. Check whether sending already started.')
      } else if (cancel) await db.update('campaigns', campaign.id, { status: 'cancelled' })
      else await launchCampaign(campaign)
      toast(cancel ? 'Broadcast cancelled' : 'Broadcast submitted. Check the status for updates.')
      setDetail(null)
    } catch (error) { toast(error instanceof Error ? error.message : 'Could not update the broadcast', 'error') }
    finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Broadcasts" sub="Send an approved template to many opted-in contacts at once. Contacts who opted out are always skipped."
        actions={<Button onClick={() => setParams({ new: '1' })}><Plus size={16} />New broadcast</Button>} />
      {!rows.length ? <EmptyState icon={<Megaphone />} title="No broadcasts yet" body="Pick a template, choose who gets it and send now or schedule it." action={<Button onClick={() => setParams({ new: '1' })}>New broadcast</Button>} /> : (
        <Panel className="overflow-hidden">
          <div className="scroll-x">
            <table className="w-full min-w-[820px] text-left text-[15px]">
              <thead className="border-b border-line bg-mist text-sm text-ink-2">
                <tr><th className="px-4 py-3 font-medium">Broadcast</th><th className="py-3 pr-3 font-medium">Status</th><th className="py-3 pr-3 text-right font-medium">Recipients</th><th className="py-3 pr-3 text-right font-medium">Delivered</th><th className="py-3 pr-3 text-right font-medium">Read</th><th className="py-3 pr-3 text-right font-medium">Replied</th><th className="py-3 pr-4 font-medium">When</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} onClick={() => setDetail(c)} className="cursor-pointer border-b border-line hover:bg-mist/60">
                    <td className="px-4 py-3"><div className="font-semibold">{c.name}</div><div className="text-sm text-ink-3">{tName(c.template_id)}</div></td>
                    <td className="py-3 pr-3"><Badge tone={tone[c.status]} className="capitalize">{c.status}</Badge></td>
                    <td className="py-3 pr-3 text-right tabular-nums">{awaitingSheet(c) ? 'At send time' : num(c.stats.total)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{pct(c.stats.delivered, c.stats.sent)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-tick">{pct(c.stats.read, c.stats.sent)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{pct(c.stats.replied, c.stats.sent)}</td>
                    <td className="whitespace-nowrap py-3 pr-4 text-ink-3">{c.scheduled_at ? dateTime(c.scheduled_at) : 'Not scheduled'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {live && (
        <Modal open onClose={() => setDetail(null)} title={live.name} wide
          footer={<>
            {(live.status === 'draft' || live.status === 'scheduled') && <Button disabled={busy} variant="ghost" className="mr-auto text-rose" onClick={() => changeCampaign(live, true)}>Cancel broadcast</Button>}
            {(live.status === 'draft' || live.status === 'scheduled') && <Button disabled={busy} onClick={() => changeCampaign(live, false)}><Play size={16} />Send now</Button>}
          </>}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([['Recipients', live.stats.total], ['Sent', live.stats.sent], ['Delivered', live.stats.delivered], ['Read', live.stats.read], ['Replied', live.stats.replied], ['Failed', live.stats.failed]] as [string, number][]).map(([l, v]) => (
              <div key={l} className="rounded-xl bg-mist p-3"><div className="text-sm text-ink-3">{l}</div><div className={clsx('text-2xl font-extrabold tabular-nums', l === 'Read' && 'text-tick', l === 'Failed' && v > 0 && 'text-rose')}>{l === 'Recipients' && awaitingSheet(live) ? 'At send time' : num(v)}</div>{l !== 'Recipients' && l !== 'Sent' && <div className="text-sm text-ink-3">{pct(v, live.stats.sent)}</div>}</div>
            ))}
          </div>
          {live.status === 'sending' && <div className="mt-4 h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-leaf transition-all" style={{ width: pct(live.stats.sent, live.stats.total) }} /></div>}
          <dl className="mt-5 grid gap-2 text-[15px] sm:grid-cols-2">
            <div><dt className="text-sm text-ink-3">Template</dt><dd className="font-medium">{tName(live.template_id)}</dd></div>
            <div><dt className="text-sm text-ink-3">Audience</dt><dd className="font-medium">{live.audience_type === 'tags' ? `Tags: ${live.audience_tags.join(', ')}` : live.audience_type === 'sheet' ? 'Google Sheet' : live.audience_type === 'csv' ? (live.audience_tags.includes('selected') ? 'Selected contacts' : 'Uploaded CSV') : 'All opted-in contacts'}</dd></div>
            <div><dt className="text-sm text-ink-3">Estimated Meta cost</dt><dd className="font-medium tabular-nums">{live.audience_type === 'sheet' && supabase ? 'See Meta billing for actual charges' : inr(live.est_cost, { decimals: 2 })}</dd></div>
            <div><dt className="text-sm text-ink-3">Retry failed sends</dt><dd className="font-medium">{live.retry_failed ? 'Yes, after 2 hours' : 'No'}</dd></div>
          </dl>
        </Modal>
      )}
      {open && <Wizard selected={selected} onClose={() => setParams({}, { replace: true })} />}
    </div>
  )
}

function Wizard({ selected, onClose }: { selected: Set<string> | null; onClose: () => void }) {
  const toast = useToast()
  const { rows: templates } = useTable('templates')
  const { rows: contacts, loading, error } = useTable('contacts')
  const [saving, setSaving] = useState(false)
  const approved = templates.filter((t) => t.status === 'approved' && t.category !== 'authentication')
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [tid, setTid] = useState(approved[0]?.id ?? '')
  const [aType, setAType] = useState<Campaign['audience_type']>(selected ? 'csv' : 'tags')
  const [tags, setTags] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const csvRead = useRef(0)
  const [csvName, setCsvName] = useState('')
  const [csvRows, setCsvRows] = useState<{ phone: string; vars: Record<string, string> }[]>([])
  const { primary } = useWhatsApp()
  const tier = primary?.messaging_tier ?? ''
  const limit = Number(tier.replace(/[^\d]/g, '')) * (/k/i.test(tier) ? 1000 : 1)
  const [vars, setVars] = useState<Record<string, string>>({ '1': '{{name}}' })
  const [when, setWhen] = useState<'now' | 'later'>('now')
  const [at, setAt] = useState('')
  const [retry, setRetry] = useState(true)
  useEffect(() => { if (!tid && approved[0]) setTid(approved[0].id) }, [approved, tid])

  const tpl = approved.find((t) => t.id === tid)
  const allTags = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))].sort(), [contacts])
  const optedIn = contacts.filter((c) => c.opted_in && !c.phone.startsWith('ig:') && normPhone(c.phone))
  const recipients = selected
    ? optedIn.filter((c) => selected.has(c.id)).map((c) => ({ contact_id: c.id, phone: c.phone, vars: {} }))
    : csvRows
  const fromSheet = aType === 'sheet' && !!supabase
  const audience = aType === 'all' ? optedIn.length : aType === 'tags' ? optedIn.filter((c) => c.tags.some((t) => tags.includes(t))).length : aType === 'csv' ? recipients.length : fromSheet ? 0 : 1950
  const varKeys = tpl ? [...new Set([...tpl.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))] : []
  const cost = audience * (tpl ? META_RATES_INR[tpl.category] : 0)
  const validAudience = aType === 'sheet' ? /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+/.test(sheet.trim()) : !loading && !error && audience > 0
  const stepsOk = [!!name.trim() && !!tpl, validAudience, varKeys.every((k) => vars[k]?.trim()), when === 'now' || !!at]

  async function create() {
    if (saving || !stepsOk.every(Boolean)) return
    const scheduled = when === 'later' ? new Date(at) : null
    if (scheduled && !(scheduled.getTime() > Date.now())) { toast('Choose a future date and time', 'error'); return }
    setSaving(true)
    try {
      const status = scheduled ? 'scheduled' : 'draft'
      // Imported campaigns are inert until every recipient has been saved successfully.
      const c = await db.insert('campaigns', {
        name: name.trim(), template_id: tid, audience_type: aType, audience_tags: selected ? ['selected'] : aType === 'tags' ? tags : [],
        sheet_url: aType === 'sheet' ? sheet.trim() : null, variables: vars,
        status: aType === 'csv' ? 'cancelled' : status, scheduled_at: scheduled?.toISOString() ?? null,
        stats: { total: audience, sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 }, est_cost: Number(cost.toFixed(2)), retry_failed: retry,
      })
      if (aType === 'csv') {
        await addCsvRecipients(c.id, recipients)
        await db.update('campaigns', c.id, { status })
      }
      onClose()
      if (scheduled) toast(`Scheduled for ${dateTime(scheduled.toISOString())}`)
      else {
        try { await launchCampaign(c); toast('Broadcast submitted. Check the status for updates.') }
        catch (e) { toast(e instanceof Error ? e.message : 'Could not confirm sending. Check the broadcast before retrying.', 'error') }
      }
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save the broadcast. Check the list before retrying.', 'error') }
    finally { setSaving(false) }
  }

  const titles = ['Message', 'Audience', 'Personalise', 'Schedule']
  return (
    <Modal open onClose={() => { if (!saving) onClose() }} wide title="New broadcast"
      footer={<>
        {step > 0 && <Button disabled={saving} variant="ghost" className="mr-auto" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < 3 ? <Button disabled={!stepsOk[step]} onClick={() => setStep(step + 1)}>Continue</Button> : <Button disabled={saving || !stepsOk.every(Boolean)} onClick={create}>{saving ? 'Saving…' : when === 'later' ? 'Schedule broadcast' : fromSheet ? 'Send to sheet recipients' : `Send to ${num(audience)} ${audience === 1 ? 'contact' : 'contacts'}`}</Button>}
      </>}>
      <ol className="mb-5 flex flex-wrap gap-2 text-sm">
        {titles.map((t, i) => <li key={t} className={clsx('rounded-full px-3 py-1 font-medium', i === step ? 'bg-black text-white' : i < step ? 'bg-lime text-black' : 'bg-mist text-ink-3')}>{i + 1}. {t}</li>)}
      </ol>
      <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          {step === 0 && <>
            <label className="block"><span className="label">Broadcast name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sankranti early access" /></label>
            <label className="block"><span className="label">Approved template</span>
              <select className="field" value={tid} onChange={(e) => setTid(e.target.value)}>{approved.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}</select>
            </label>
            {!approved.length && <p className="text-sm text-rose">You need an approved marketing or utility template first.</p>}
          </>}
          {step === 1 && <>
            {selected ? <div>
              <h3 className="font-semibold">Selected contacts</h3>
              <p className="text-sm text-ink-3">{loading ? 'Checking your selection…' : error ? 'Could not check your contacts.' : !selected.size ? 'Return to Contacts and select your recipients again.' : `${selected.size - audience} unavailable or opted-out contacts skipped.`}</p>
              <ul className="mt-2 max-h-40 overflow-auto">{optedIn.filter((c) => selected.has(c.id)).map((c) => <li key={c.id}>{c.name} · {c.phone}</li>)}</ul>
            </div> : <div className="grid gap-2 sm:grid-cols-2">
              {([['tags', 'Contacts with tags'], ['all', 'All opted-in contacts'], ['sheet', 'Google Sheet'], ['csv', 'Upload CSV']] as [Campaign['audience_type'], string][]).map(([v, l]) => (
                <button key={v} type="button" onClick={() => setAType(v)} aria-pressed={aType === v} className={clsx('rounded-xl border p-3 text-left font-semibold', aType === v ? 'border-forest bg-bubble/40' : 'border-line')}>{l}</button>
              ))}
            </div>}
            {aType === 'tags' && <div className="flex flex-wrap gap-2">{allTags.map((t) => <button key={t} type="button" onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])} aria-pressed={tags.includes(t)} className={clsx('rounded-full border px-3 py-1 text-sm', tags.includes(t) ? 'border-forest bg-forest text-white' : 'border-line')}>{t}</button>)}</div>}
            {aType === 'sheet' && <label className="block"><span className="label">Sheet link</span><input className="field" value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." /><span className="mt-1 block text-[13px] text-ink-3">Needs a column named phone. Other columns can fill variables. Connect Google Sheets in Integrations.</span></label>}
            {aType === 'csv' && !selected && <label className="block"><span className="label">CSV file with a phone column (other columns can fill variables)</span><input type="file" accept=".csv" className="field" onChange={async (e) => {
              const request = ++csvRead.current
              setCsvRows([])
              setCsvName('')
              const f = e.target.files?.[0]; if (!f) return
              try {
                const unique = new Map<string, Record<string, string>>()
                const blocked = new Set(contacts.filter((c) => !c.opted_in).map((c) => normPhone(c.phone)))
                const text = await f.text()
                if (request !== csvRead.current) return
                for (const row of parseCsv(text)) {
                  const phone = normPhone(row.phone ?? row.mobile ?? row.whatsapp ?? row.number ?? '')
                  if (phone && !blocked.has(phone) && !/^(no|false|0)$/i.test(row.opted_in)) unique.set(phone, row)
                }
                if (unique.size) setCsvName(f.name)
                setCsvRows(Array.from(unique, ([phone, vars]) => ({ phone, vars })))
                if (!unique.size) toast('The CSV has no eligible phone numbers.', 'error')
              } catch { if (request === csvRead.current) toast('Could not read the CSV file', 'error') }
            }} />{csvName && <span className="mt-1 block break-all text-sm" role="status">Loaded {csvName}</span>}</label>}
            <p className="rounded-xl bg-mist px-3 py-2.5">{fromSheet ? 'Recipients are counted when the sheet is read at send time.' : <><b className="tabular-nums">{num(audience)}</b> eligible {audience === 1 ? 'contact' : 'contacts'}{aType === 'sheet' ? ' (sample count)' : ''}.</>}</p>
            {limit > 0 && audience > limit && <p className="rounded-xl bg-[#fdf1d6] px-3 py-2.5 text-[#8a5a00]">Your number can start conversations with {num(limit)} new customers a day. Meta will refuse the rest; verify your business to raise the limit, or split this into several days.</p>}
          </>}
          {step === 2 && <>
            {varKeys.length ? varKeys.map((k) => (
              <label key={k} className="block"><span className="label">Variable {`{{${k}}}`}</span>
                <input className="field" list="var-sources" value={vars[k] ?? ''} onChange={(e) => setVars({ ...vars, [k]: e.target.value })} placeholder="Fixed text or {{name}}" />
              </label>
            )) : <p className="text-ink-3">This template has no variables.</p>}
            <datalist id="var-sources"><option value="{{name}}" /><option value="{{first_name}}" /><option value="{{city}}" /></datalist>
            <p className="text-[13px] text-ink-3">Use {'{{name}}'} or {'{{city}}'} to fill from each contact.</p>
          </>}
          {step === 3 && <>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['now', 'later'] as const).map((w) => <button key={w} type="button" onClick={() => setWhen(w)} aria-pressed={when === w} className={clsx('rounded-xl border p-3 text-left font-semibold', when === w ? 'border-forest bg-bubble/40' : 'border-line')}>{w === 'now' ? 'Send now' : 'Schedule for later'}</button>)}
            </div>
            {when === 'later' && <label className="block"><span className="label">Date and time ({Intl.DateTimeFormat().resolvedOptions().timeZone})</span><input type="datetime-local" className="field" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><span><b>Retry failed sends</b><br /><span className="text-sm text-ink-3">Try again once, 2 hours later</span></span><Toggle label="Retry failed sends" checked={retry} onChange={setRetry} /></label>
            <div className="rounded-xl bg-forest p-4 text-white"><div className="text-sm text-white/70">Estimated Meta cost</div><div className="text-2xl font-extrabold tabular-nums">{fromSheet ? 'Calculated at send time' : inr(cost, { decimals: 2 })}</div><div className="text-sm text-white/70">{fromSheet ? 'Per recipient' : num(audience) + ' ×'} ₹{tpl ? META_RATES_INR[tpl.category] : 0} {tpl?.category}, plus GST</div></div>
          </>}
        </div>
        <div><div className="label">Preview</div><div className="chat-wall rounded-2xl p-4">{tpl ? <Preview t={{ ...tpl, body: fillVars(tpl.body, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, v.replace('{{name}}', 'Sowmya').replace('{{first_name}}', 'Sowmya').replace('{{city}}', 'Vijayawada')]))) }} /> : <p className="text-ink-3">Pick a template</p>}</div></div>
      </div>
    </Modal>
  )
}
