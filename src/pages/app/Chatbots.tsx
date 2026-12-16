import clsx from 'clsx'
import { ArrowLeft, Bot, CircleHelp, ClipboardList, GitBranch, ListChecks, MessageSquareText, MousePointerClick, Play, Plus, Sparkles, Trash, UserCheck, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { num, timeAgo } from '../../lib/format'
import { db, uid, useTable } from '../../lib/store'
import type { Flow, FlowNode, FlowNodeConfig, FlowNodeType } from '../../lib/types'
import { aiTestAgent, errorText } from '../../lib/actions'
import { Badge, Button, EmptyState, Modal, PageHeader, Panel, Toggle, useToast } from '../../components/ui'
import { GuidePanel, GuideToggle } from '../../components/app/Guide'

const kinds: Record<FlowNodeType, { label: string; icon: typeof Bot; color: string; help: string }> = {
  trigger: { label: 'Trigger', icon: MousePointerClick, color: '#000000', help: 'What starts the flow' },
  message: { label: 'Send message', icon: MessageSquareText, color: '#111111', help: 'Text, image or catalog' },
  buttons: { label: 'Buttons', icon: ListChecks, color: '#1d65b7', help: 'Up to 3 reply buttons' },
  question: { label: 'Ask a question', icon: CircleHelp, color: '#7a4cc2', help: 'Save the answer to a field' },
  condition: { label: 'Condition', icon: GitBranch, color: '#b4572e', help: 'Branch on tag or answer' },
  action: { label: 'Action', icon: Zap, color: '#8a6a00', help: 'Tag, update stage, call webhook' },
  handoff: { label: 'Hand off', icon: UserCheck, color: '#c2185b', help: 'Assign to a person' },
  ai: { label: 'AI reply', icon: Sparkles, color: '#0f7c86', help: 'AI answers from your knowledge base' },
  form: { label: 'Send a form', icon: ClipboardList, color: '#5b6b0f', help: 'Open a WhatsApp Form' },
}

const actionLabel: Record<string, string> = { add_tag: 'Add tag', remove_tag: 'Remove tag', set_stage: 'Set stage', set_attribute: 'Save field', webhook: 'Call webhook' }
function summary(n: FlowNode, forms: { id: string; name: string }[]) {
  const c = n.config ?? {}
  if (n.type === 'action' && c.action) return `${actionLabel[c.action]}: ${c.key ? `${c.key} = ` : ''}${c.value ?? ''}`
  if (n.type === 'condition' && c.field) return `If ${c.field}${c.key ? ` ${c.key}` : ''} ${c.op === 'equals' ? 'is' : c.op === 'not_contains' ? 'does not contain' : 'contains'} “${c.value ?? ''}”`
  if (n.type === 'question' && c.save_to) return `${n.body} (saved to ${c.save_to})`
  if (n.type === 'form') return forms.find((f) => f.id === c.form_id)?.name ?? 'Choose a form'
  return n.body
}

const triggerLabel: Record<Flow['trigger_type'], string> = { keyword: 'Keyword', any_message: 'Any message', ad_click: 'Ad click', button: 'Button tap', new_contact: 'New contact' }

export function Chatbots() {
  const nav = useNavigate()
  const toast = useToast()
  const { rows } = useTable('flows')
  async function create() {
    let f
    try { f = await db.insert('flows', {
      name: 'Untitled flow', trigger_type: 'keyword', trigger_value: 'start', active: false, runs: 0, completion_rate: 0, updated_at: new Date().toISOString(),
      nodes: [{ id: 'n1', type: 'trigger', title: 'Customer sends a keyword', body: 'Keyword: start', x: 40, y: 140, next: ['n2'] }, { id: 'n2', type: 'message', title: 'Reply', body: 'Hi! How can we help you today?', x: 320, y: 140, next: [] }],
    }) } catch (e) { toast(errorText(e, 'Could not create the flow'), 'error'); return }
    nav(`/app/chatbots/${f.id}`)
  }
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Chatbots" sub="Flows that reply on their own, collect details and hand over to your team when needed." actions={<Button onClick={create}><Plus size={16} />New flow</Button>} />
      {!rows.length ? <EmptyState icon={<Bot />} title="No chatbot flows yet" body="Start with a welcome menu that answers the most common questions." action={<Button onClick={create}>New flow</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((f) => (
            <Panel key={f.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <Link to={`/app/chatbots/${f.id}`} className="min-w-0"><h2 className="truncate text-lg font-bold hover:underline">{f.name}</h2></Link>
                <Toggle label={`Turn ${f.name} ${f.active ? 'off' : 'on'}`} checked={f.active} onChange={async (v) => {
                  try { await db.update('flows', f.id, { active: v }); toast(v ? 'Flow is live' : 'Flow paused') }
                  catch (e) { toast(errorText(e, 'Could not update the flow'), 'error') }
                }} />
              </div>
              <p className="mt-1 text-[15px] text-ink-2">{triggerLabel[f.trigger_type]}: {f.trigger_value}</p>
              <div className="mt-3 flex flex-wrap gap-1">{f.nodes.slice(1, 6).map((n) => { const K = kinds[n.type]; return <span key={n.id} className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: K.color }} title={n.title}><K.icon size={14} /></span> })}</div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-sm">
                <div><dt className="text-ink-3">Runs</dt><dd className="font-bold tabular-nums">{num(f.runs)}</dd></div>
                <div><dt className="text-ink-3">Completed</dt><dd className="font-bold tabular-nums">{Math.round(f.completion_rate * 100)}%</dd></div>
                <div><dt className="text-ink-3">Edited</dt><dd className="font-bold">{timeAgo(f.updated_at)}</dd></div>
              </dl>
              <Link to={`/app/chatbots/${f.id}`} className="mt-4 inline-flex h-10 items-center justify-center rounded-full border border-line font-semibold hover:border-ink-3">Open builder</Link>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}

const W = 220, H = 92
const stepTypes = (Object.keys(kinds) as FlowNodeType[]).filter((type) => type !== 'trigger')

export function ChatbotBuilder() {
  const { id } = useParams()
  const toast = useToast()
  const { rows, loading, error } = useTable('flows')
  const { rows: team } = useTable('team_members')
  const { rows: forms } = useTable('forms')
  const flow = rows.find((f) => f.id === id)
  const [draft, setDraft] = useState<Flow | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [test, setTest] = useState(false)
  const [saving, setSaving] = useState(false)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const stepName = useRef<HTMLInputElement>(null)
  useEffect(() => { if (flow && (!draft || draft.id !== flow.id)) setDraft(structuredClone(flow)) }, [flow, draft])
  if (!draft || draft.id !== id) return <div className="p-8 text-ink-3">{loading || flow ? 'Loading…' : <><h1>{error ? 'Could not load this flow.' : 'Flow not found.'}</h1><Link to="/app/chatbots" className="underline">Back to chatbots</Link></>}</div>

  const setNodes = (fn: (n: FlowNode[]) => FlowNode[]) => setDraft((d) => d && { ...d, nodes: fn(d.nodes) })
  const node = draft.nodes.find((n) => n.id === sel)
  const upd = (p: Partial<FlowNode>) => setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, ...p } : n)))
  const updCfg = (p: Partial<FlowNodeConfig>) => node && upd({ config: { ...(node.config ?? {}), ...p } })
  const others = draft.nodes.filter((x) => x.id !== node?.id && x.type !== 'trigger')
  const nextSelect = (i: number, label: string) => (
    <label className="mt-3 block"><span className="label">{label}</span>
      <select className="field" value={node?.next?.[i] ?? ''} onChange={(e) => { const nx = [...(node?.next ?? [])]; nx[i] = e.target.value; upd({ next: nx }) }}>
        <option value="">End flow</option>{others.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
      </select>
    </label>
  )

  function onDown(e: RPointerEvent, n: FlowNode) {
    const r = canvas.current!.getBoundingClientRect()
    drag.current = { id: n.id, dx: e.clientX - r.left + canvas.current!.scrollLeft - n.x, dy: e.clientY - r.top + canvas.current!.scrollTop - n.y }
    e.currentTarget.setPointerCapture(e.pointerId)
    setSel(n.id)
  }
  function onMove(e: RPointerEvent) {
    const d = drag.current; if (!d) return
    const r = canvas.current!.getBoundingClientRect()
    const x = Math.max(0, e.clientX - r.left + canvas.current!.scrollLeft - d.dx), y = Math.max(0, e.clientY - r.top + canvas.current!.scrollTop - d.dy)
    setNodes((ns) => ns.map((n) => (n.id === d.id ? { ...n, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 } : n)))
  }
  function addNode(type: FlowNodeType) {
    const last = node ?? draft!.nodes[draft!.nodes.length - 1]
    const defaults: Partial<Record<FlowNodeType, FlowNodeConfig>> = { action: { action: 'add_tag', value: '' }, condition: { field: 'answer', op: 'contains', value: '' }, question: { save_to: '' } }
    const nn: FlowNode = { id: uid().slice(0, 8), type, title: kinds[type].label, body: type === 'buttons' ? 'Choose an option' : type === 'question' ? 'Please reply with…' : '', options: type === 'buttons' ? ['Option 1', 'Option 2'] : undefined, config: defaults[type], x: (last?.x ?? 0) + 280, y: last?.y ?? 120, next: [] }
    // Never replace an existing branch when placing a new step on the canvas.
    setNodes((ns) => [...ns.map((n) => (n.id === last?.id && !['buttons', 'condition', 'handoff'].includes(n.type) && !n.next?.[0] ? { ...n, next: [nn.id] } : n)), nn])
    setSel(nn.id)
    requestAnimationFrame(() => {
      canvas.current?.scrollTo({ left: nn.x - 32, top: nn.y - 32 })
      stepName.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  async function save() {
    setSaving(true)
    try {
      await db.update('flows', draft!.id, { name: draft!.name, nodes: draft!.nodes, trigger_type: draft!.trigger_type, trigger_value: draft!.trigger_value, active: draft!.active, updated_at: new Date().toISOString() })
      toast('Flow saved')
    } catch (e) { toast(errorText(e, 'Could not save the flow'), 'error') }
    finally { setSaving(false) }
  }
  const maxX = Math.max(...draft.nodes.map((n) => n.x)) + W + 200, maxY = Math.max(...draft.nodes.map((n) => n.y)) + H + 200

  return (
    <div className="relative flex h-[calc(100dvh-56px-37px)] min-h-[480px] flex-col bg-white lg:h-[calc(100dvh-37px)]">
      <h1 className="sr-only">Chatbot builder for {draft.name}</h1>
      <GuidePanel floating />
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Link to="/app/chatbots" className="rounded-full p-1.5 hover:bg-mist" aria-label="Back to chatbots"><ArrowLeft size={20} /></Link>
        <input aria-label="Flow name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="min-w-36 flex-1 rounded-lg px-2 py-1 text-lg font-bold outline-none hover:bg-mist focus:bg-mist max-md:basis-[calc(100%-44px)]" />
        <select aria-label="Trigger" value={draft.trigger_type} onChange={(e) => setDraft({ ...draft, trigger_type: e.target.value as Flow['trigger_type'] })} className="field w-auto py-1.5 text-sm">
          {Object.entries(triggerLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input aria-label="Trigger value" value={draft.trigger_value} onChange={(e) => setDraft({ ...draft, trigger_value: e.target.value })} className="field w-44 py-1.5 text-sm" placeholder="hi, hello" />
        <label className="flex items-center gap-2 text-sm font-medium">Live <Toggle label="Flow live" checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} /></label>
        <GuideToggle compact />
        <Button size="sm" variant="outline" onClick={() => setTest(true)}><Play size={14} />Test</Button>
        <Button size="sm" variant="lime" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
        <select aria-label="Add a step" className="field py-2 font-semibold md:hidden" value="" onChange={(e) => addNode(e.target.value as FlowNodeType)}>
          <option value="" disabled>Add a step</option>
          {stepTypes.map((k) => <option key={k} value={k}>{kinds[k].label}</option>)}
        </select>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-52 shrink-0 space-y-1 overflow-y-auto border-r border-line p-3 md:block">
          <div className="px-1 pb-1 text-sm text-ink-3">Add a step</div>
          {stepTypes.map((k) => {
            const K = kinds[k]
            return <button key={k} onClick={() => addNode(k)} className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-mist"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white" style={{ background: K.color }}><K.icon size={16} /></span><span className="leading-tight"><span className="block text-[15px] font-semibold">{K.label}</span><span className="text-[12px] text-ink-3">{K.help}</span></span></button>
          })}
        </div>
        <div ref={canvas} role="region" aria-label="Flow canvas" tabIndex={0} className="relative flex-1 overflow-auto bg-mist" style={{ backgroundImage: 'radial-gradient(#d2d2ca 1px, transparent 1px)', backgroundSize: '20px 20px' }} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} onClick={(e) => e.target === e.currentTarget && setSel(null)}>
          <svg className="pointer-events-none absolute left-0 top-0" width={maxX} height={maxY}>
            {draft.nodes.flatMap((n) => (n.next ?? []).map((t, i) => {
              const to = draft.nodes.find((m) => m.id === t); if (!to) return null
              const x1 = n.x + W, y1 = n.y + (n.type === 'buttons' && n.options ? 95 + i * 24.5 : 18), x2 = to.x, y2 = to.y + 18
              return <path key={n.id + t + i} d={`M${x1},${y1} C${x1 + 60},${y1} ${x2 - 60},${y2} ${x2},${y2}`} fill="none" stroke="#8a968f" strokeWidth="2" />
            }))}
          </svg>
          <div style={{ width: maxX, height: maxY }} className="relative" onClick={(e) => e.target === e.currentTarget && setSel(null)}>
            {draft.nodes.map((n) => {
              const K = kinds[n.type]
              return (
                <button key={n.id} type="button" aria-pressed={sel === n.id}
                  onPointerDown={(e) => onDown(e, n)} onClick={(e) => {
                    setSel(n.id)
                    if (e.detail === 0) requestAnimationFrame(() => stepName.current?.focus())
                  }} style={{ left: n.x, top: n.y, width: W }}
                  className={clsx('absolute cursor-grab touch-none select-none rounded-2xl border-2 bg-white text-left shadow-sm active:cursor-grabbing', sel === n.id ? 'border-black shadow-[0_0_0_4px_#b8f000]' : 'border-transparent')}>
                  <span className="flex items-center gap-2 rounded-t-[14px] px-3 py-2 text-white" style={{ background: K.color }}><K.icon size={15} /><span className="truncate text-sm font-semibold"><span className="sr-only">Edit </span>{n.title || K.label}</span></span>
                  <span className="block px-3 py-2 text-[13px] leading-snug text-ink-2"><span className="line-clamp-2">{summary(n, forms) || K.help}</span>
                    {n.options && <span className="mt-1.5 block space-y-1">{n.options.map((o, i) => <span key={i} className="block rounded-md bg-tick-soft px-2 py-0.5 text-[12px] font-semibold text-[#1d5fae]">{o}</span>)}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        {node && (
          <div className="absolute inset-x-0 bottom-0 z-20 max-h-[60vh] overflow-y-auto border-t border-line bg-white p-4 md:static md:max-h-none md:w-80 md:border-l md:border-t-0">
            <div className="flex items-center gap-3"><Badge tone="dark">{kinds[node.type].label}</Badge>
              <span className="flex-1" />
              {node.type !== 'trigger' && <button onClick={() => {
                // Branch positions match their buttons or yes/no outcomes. Never shift a later branch into a deleted slot.
                setNodes((ns) => ns.filter((x) => x.id !== node.id).map((x) => ({ ...x, next: x.next?.map((t) => t === node.id ? '' : t) })))
                setSel(null)
              }} className="rounded-full p-2 text-rose hover:bg-mist" aria-label="Delete step"><Trash size={16} /></button>}
              <Button variant="outline" size="sm" className="md:hidden" onClick={() => setSel(null)}>Done</Button>
            </div>
            <label className="mt-3 block"><span className="label">Step name</span><input ref={stepName} className="field" value={node.title} onChange={(e) => upd({ title: e.target.value })} /></label>
            {!['action', 'condition'].includes(node.type) && (
              <label className="mt-3 block"><span className="label">{node.type === 'question' ? 'Question to ask' : node.type === 'handoff' ? 'Note for the team' : node.type === 'ai' ? 'Note (the AI uses your knowledge base)' : node.type === 'form' ? 'Message above the form button' : node.type === 'trigger' ? 'Description' : 'Message'}</span><textarea className="field" rows={3} value={node.body} onChange={(e) => upd({ body: e.target.value })} /><span className="mt-1 block text-[12px] text-ink-3">Use {'{{first_name}}'} or any saved answer, like {'{{city}}'}.</span></label>
            )}
            {node.type === 'question' && <label className="mt-3 block"><span className="label">Save the answer to field</span><input className="field" value={node.config?.save_to ?? ''} onChange={(e) => updCfg({ save_to: e.target.value })} placeholder="City" /></label>}
            {node.type === 'action' && <>
              <label className="mt-3 block"><span className="label">Action</span>
                <select className="field" value={node.config?.action ?? 'add_tag'} onChange={(e) => updCfg({ action: e.target.value as FlowNodeConfig['action'] })}>{Object.entries(actionLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              {node.config?.action === 'set_attribute' && <label className="mt-3 block"><span className="label">Field name</span><input className="field" value={node.config?.key ?? ''} onChange={(e) => updCfg({ key: e.target.value })} placeholder="Budget" /></label>}
              <label className="mt-3 block"><span className="label">{node.config?.action === 'set_stage' ? 'Stage' : node.config?.action === 'webhook' ? 'HTTPS URL' : 'Value'}</span>
                {node.config?.action === 'set_stage'
                  ? <select className="field" value={node.config?.value ?? 'qualified'} onChange={(e) => updCfg({ value: e.target.value })}>{['new', 'contacted', 'qualified', 'won', 'lost'].map((x) => <option key={x}>{x}</option>)}</select>
                  : <input className="field" value={node.config?.value ?? ''} onChange={(e) => updCfg({ value: e.target.value })} placeholder={node.config?.action === 'webhook' ? 'https://' : 'Silk lead'} />}
              </label>
            </>}
            {node.type === 'condition' && <>
              <label className="mt-3 block"><span className="label">Check</span>
                <select className="field" value={node.config?.field ?? 'answer'} onChange={(e) => updCfg({ field: e.target.value as FlowNodeConfig['field'] })}><option value="answer">A saved answer</option><option value="tag">Contact tags</option><option value="stage">Contact stage</option><option value="attribute">A contact field</option></select>
              </label>
              {(node.config?.field === 'answer' || node.config?.field === 'attribute') && <label className="mt-3 block"><span className="label">Field name</span><input className="field" value={node.config?.key ?? ''} onChange={(e) => updCfg({ key: e.target.value })} placeholder="city" /></label>}
              <div className="mt-3 grid grid-cols-[1fr_1.2fr] gap-2">
                <select aria-label="Comparison" className="field" value={node.config?.op ?? 'contains'} onChange={(e) => updCfg({ op: e.target.value as FlowNodeConfig['op'] })}><option value="contains">contains</option><option value="equals">is</option><option value="not_contains">does not contain</option></select>
                <input aria-label="Value" className="field" value={node.config?.value ?? ''} onChange={(e) => updCfg({ value: e.target.value })} placeholder="value" />
              </div>
              {nextSelect(0, 'If yes, then')}
              {nextSelect(1, 'Otherwise')}
            </>}
            {node.type === 'handoff' && <label className="mt-3 block"><span className="label">Assign to</span>
              <select className="field" value={node.config?.assign_to ?? ''} onChange={(e) => updCfg({ assign_to: e.target.value || undefined })}><option value="">Least busy teammate</option>{team.filter((t) => t.status === 'active').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            </label>}
            {node.type === 'form' && <label className="mt-3 block"><span className="label">Form</span>
              <select className="field" value={node.config?.form_id ?? ''} onChange={(e) => updCfg({ form_id: e.target.value })}><option value="">Choose a published form</option>{forms.map((f) => <option key={f.id} value={f.id} disabled={f.status !== 'published'}>{f.name}{f.status !== 'published' ? ' (publish it first)' : ''}</option>)}</select>
            </label>}
            {node.type === 'buttons' && (
              <div className="mt-3"><span className="label">Buttons</span>
                {(node.options ?? []).map((o, i) => (
                  <div key={i} className="mb-2 space-y-1 rounded-xl bg-mist p-2">
                    <input aria-label={`Button ${i + 1} text`} className="field py-1.5" maxLength={20} value={o} onChange={(e) => upd({ options: node.options!.map((x, j) => (j === i ? e.target.value : x)) })} />
                    <select className="field py-1.5 text-sm" aria-label={`Next step for ${o}`} value={node.next?.[i] ?? ''} onChange={(e) => { const nx = [...(node.next ?? [])]; nx[i] = e.target.value; upd({ next: nx }) }}>
                      <option value="">Then: end flow</option>{draft.nodes.filter((x) => x.id !== node.id && x.type !== 'trigger').map((x) => <option key={x.id} value={x.id}>Then: {x.title}</option>)}
                    </select>
                  </div>
                ))}
                {(node.options?.length ?? 0) < 3 && <Button size="sm" variant="outline" onClick={() => upd({ options: [...(node.options ?? []), `Option ${(node.options?.length ?? 0) + 1}`] })}>Add button</Button>}
              </div>
            )}
            {!['buttons', 'handoff', 'condition'].includes(node.type) && nextSelect(0, node.type === 'form' ? 'After the form is submitted' : node.type === 'question' ? 'After they answer' : 'Next step')}
          </div>
        )}
      </div>
      {test && <Simulator flow={draft} onClose={() => setTest(false)} />}
    </div>
  )
}

function Simulator({ flow, onClose }: { flow: Flow; onClose: () => void }) {
  type Line = { from: 'bot' | 'you' | 'sys'; text: string }
  const [lines, setLines] = useState<Line[]>([])
  const [cur, setCur] = useState<FlowNode | null>(null)
  const [answer, setAnswer] = useState('')
  const byId = (i?: string) => flow.nodes.find((n) => n.id === i)

  async function run(n: FlowNode | undefined, acc: Line[] = []) {
    let node = n
    const out = [...acc]
    const visited = new Set<string>()
    while (node) {
      // A reply starts a fresh run. Stop automatic cycles before they lock the browser.
      if (visited.has(node.id)) {
        setCur(null)
        setLines([...out, { from: 'sys', text: `Test stopped. “${node.title}” repeats without waiting for a reply.` }])
        return
      }
      visited.add(node.id)
      if (node.type === 'message') out.push({ from: 'bot', text: node.body })
      if (node.type === 'ai') {
        const q = [...out].reverse().find((l) => l.from === 'you')?.text ?? ''
        setLines([...out, { from: 'sys', text: 'The AI is writing a reply…' }]); setCur(null)
        let handed = false
        try {
          const a = await aiTestAgent(q)
          if (a.handoff) { out.push({ from: 'sys', text: 'The AI was not sure, so it handed the chat to the team.' }); handed = true }
          else out.push({ from: 'bot', text: a.text })
        } catch (e) { out.push({ from: 'sys', text: e instanceof Error ? e.message : 'The AI could not answer' }) }
        if (handed) { node = undefined; break }
      }
      if (node.type === 'action') out.push({ from: 'sys', text: `${actionLabel[node.config?.action ?? 'add_tag']}: ${node.config?.value ?? ''}` })
      if (node.type === 'handoff') { out.push({ from: 'sys', text: `Handed to the team. ${node.body}` }); node = undefined; break }
      if (node.type === 'form') out.push({ from: 'sys', text: 'Form sent. In WhatsApp the flow continues when it is submitted.' })
      if (node.type === 'buttons' || node.type === 'question') { out.push({ from: 'bot', text: node.body }); break }
      if (node.type === 'condition') {
        const c = node.config ?? {}
        const last = [...out].reverse().find((l) => l.from === 'you')?.text.toLowerCase() ?? ''
        const v = String(c.value ?? '').toLowerCase()
        const yes = c.field === 'answer' ? (c.op === 'equals' ? last === v : c.op === 'not_contains' ? !last.includes(v) : last.includes(v)) : false
        out.push({ from: 'sys', text: `${summary(node, [])}: ${yes ? 'yes' : 'no'}${c.field !== 'answer' ? ' (contact data is checked live)' : ''}` })
        node = byId(node.next?.[yes ? 0 : 1]); continue
      }
      node = byId(node.next?.[0])
    }
    setLines(out); setCur(node ?? null)
    if (!node) setLines([...out, { from: 'sys', text: 'Flow ended' }])
  }
  useEffect(() => { const start = flow.nodes.find((n) => n.type === 'trigger'); setLines([{ from: 'you', text: flow.trigger_value.split(',')[0] || 'hi' }]); void run(byId(start?.next?.[0]), [{ from: 'you', text: flow.trigger_value.split(',')[0] || 'hi' }]) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal open onClose={onClose} title={`Test: ${flow.name}`}>
      <div className="chat-wall -mx-5 -my-4 flex min-h-[360px] flex-col gap-2 p-4">
        {lines.map((l, i) => l.from === 'sys'
          ? <div key={i} className="mx-auto rounded-full bg-white/80 px-3 py-1 text-[13px] text-ink-2">{l.text}</div>
          : <div key={i} className={clsx('max-w-[80%] whitespace-pre-line rounded-2xl px-3 py-2 shadow-sm', l.from === 'you' ? 'self-end rounded-tr-sm bg-bubble' : 'self-start rounded-tl-sm bg-white')}>{l.text}</div>)}
        {cur?.type === 'buttons' && <div className="flex flex-wrap gap-2">{cur.options?.map((o, i) => <button key={o} onClick={() => void run(byId(cur.next?.[i]), [...lines, { from: 'you', text: o }])} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-tick shadow-sm">{o}</button>)}</div>}
        {cur?.type === 'question' && <form className="mt-auto flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(byId(cur.next?.[0]), [...lines, { from: 'you', text: answer }]); setAnswer('') }}><input className="field" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type an answer" /><Button>Send</Button></form>}
      </div>
    </Modal>
  )
}
