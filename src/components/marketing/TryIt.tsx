// "Try it yourself": a phone the visitor can talk to. Each question plays a scripted reply exactly the
// way the AI agent answers customers, and the panel beside it shows what the agent did behind the scenes.
// Everything is sample data for a sample shop; nothing is sent anywhere.
import clsx from 'clsx'
import { Check, CheckCheck, ChevronLeft, RotateCcw, UserRound } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dots, Phone, SendIcon } from './devices'
import { useReducedMotion, useVisible } from './motion'
import { SplitTitle } from './kit'

type Node = 'kurta' | 'slot' | 'cod' | 'order' | 'telugu' | 'human' | 'buy' | 'book'
interface Step {
  ask: string
  reply: string
  log: string[]
  card?: { pic: string; name: string; sub: string; cta: string; next: Node }
  slots?: string[]
  link?: string
  handoff?: boolean
}

const SCRIPT: Record<Node, Step> = {
  kurta: {
    ask: 'Blue kurta M size undaa?',
    reply: 'Undi andi! Blue cotton kurta, M size lo stock undi. 3 days lo delivery.',
    card: { pic: 'kurta', name: 'Blue cotton kurta', sub: 'Size M · ₹1,450', cta: 'Buy now', next: 'buy' },
    log: ['Read the question in Telugu and English', 'Searched your catalog for “blue kurta”', 'Checked stock: size M is available', 'Sent the photo, price and a Buy button'],
  },
  buy: {
    ask: 'Buy now',
    reply: 'Here is your secure payment link for ₹1,450. UPI, cards and netbanking all work.',
    link: 'Pay ₹1,450',
    log: ['Created order #1052 for this customer', 'Made a payment link for ₹1,450', 'Will confirm the order as soon as she pays'],
  },
  slot: {
    ask: 'Saturday slot undaa?',
    reply: 'Saturday, 19 Dec lo ee slots free ga unnayi:',
    slots: ['10:00 am', '11:00 am', '4:30 pm'],
    log: ['Recognised a booking request', 'Checked your working hours for Saturday', 'Removed the slots already taken', 'Offered the 3 free slots as buttons'],
  },
  book: {
    ask: '{slot}',
    reply: 'Booked! Saturday, 19 Dec at {slot}. We’ll remind you the evening before.',
    log: ['Held the {slot} slot so no one else can take it', 'Saved the booking to your calendar', 'Scheduled a reminder for Friday evening'],
  },
  cod: {
    ask: 'COD available aa?',
    reply: 'Avunu! Cash on delivery is available on orders above ₹499. We confirm on WhatsApp before we ship.',
    log: ['Matched your saved answer about payments', 'Added the COD rule you set: above ₹499', 'Replied in the customer’s own mix of languages'],
  },
  order: {
    ask: 'Order #1049 ekkada undi?',
    reply: 'Order #1049 left our store yesterday and should reach you on Friday.',
    link: 'Track order',
    log: ['Found order #1049 for this phone number', 'Read the latest shipping status', 'Sent the status with a tracking link'],
  },
  telugu: {
    ask: 'Telugu lo cheppandi',
    reply: 'తప్పకుండా! మీకు ఏ రంగు, ఏ సైజు కావాలి? మా కొత్త కలెక్షన్ కూడా చూపిస్తాను.',
    log: ['The customer asked for Telugu', 'Switched the reply to Telugu script', 'Kept your shop’s friendly tone'],
  },
  human: {
    ask: 'Manager tho matladali',
    reply: 'Sure! Connecting you to Priya from our team. She usually replies within a few minutes.',
    handoff: true,
    log: ['The customer asked for a person', 'Paused the AI for this chat only', 'Assigned it to Priya and sent her an alert'],
  },
}

const QUESTIONS: Node[] = ['kurta', 'slot', 'cod', 'order', 'telugu', 'human']

interface Msg { id: number; me: boolean; node: Node; time: string; slot?: string }

const fill = (text: string, slot = '') => text.replace('{slot}', slot)

let seq = 0

export function TryIt() {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [typing, setTyping] = useState(false)
  const [current, setCurrent] = useState<Node | null>(null)
  const [used, setUsed] = useState<Node[]>([])
  const [touched, setTouched] = useState(false)
  const timers = useRef<number[]>([])
  const reduced = useReducedMotion()
  const busy = typing

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
  useEffect(() => clear, [])

  const [slot, setSlot] = useState('')
  const ask = (node: Node, fromVisitor = true, pick?: string) => {
    if (busy) return
    if (fromVisitor) setTouched(true)
    const step = SCRIPT[node]
    const t = new Date(2026, 11, 13, 21, 12 + msgs.length).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
    if (pick) setSlot(pick)
    setMsgs((m) => [...m, { id: ++seq, me: true, node, time: t, slot: pick }])
    setUsed((u) => (u.includes(node) ? u : [...u, node]))
    setCurrent(null)
    const wait = reduced ? 0 : 1
    timers.current.push(window.setTimeout(() => setTyping(true), 380 * wait))
    timers.current.push(window.setTimeout(() => {
      setTyping(false)
      setMsgs((m) => [...m, { id: ++seq, me: false, node, time: t, slot: pick }])
      setCurrent(node)
    }, (step.ask.length > 12 ? 1500 : 1200) * wait))
  }

  // Show one question by itself the first time the section comes into view, so people see how it works.
  const ref = useVisible<HTMLDivElement>((v) => {
    if (v && !touched && !msgs.length) timers.current.push(window.setTimeout(() => ask('kurta', false), 900))
  }, 0.6, true)

  const reset = () => { clear(); setMsgs([]); setTyping(false); setCurrent(null); setUsed([]) }
  const next = QUESTIONS.find((q) => !used.includes(q))

  return (
    <section id="try" className="scroll-mt-16 bg-black text-white">
      <div className="wrap mk-try py-20 md:py-28">
        <div style={{ gridArea: 'head' }}>
          <p className="mk-label mb-5 text-lime">Try it yourself</p>
          <SplitTitle text="Ask the shop anything" className="mk-h2 max-w-[12ch]" />
          <p className="mt-6 max-w-[26em] text-[18px] leading-relaxed text-white/75">Tap a question the way a customer would. The AI agent answers from the shop’s own catalog, hours and rules, in the customer’s language.</p>
        </div>

        <div style={{ gridArea: 'chips' }} className="self-start">
          <p className="mb-3 text-[14px] font-semibold text-white/75" id="try-q">Questions customers ask</p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="try-q">
            {QUESTIONS.map((q) => (
              <button key={q} type="button" onClick={() => ask(q)} disabled={busy}
                className={clsx('mk-qchip', used.includes(q) && 'used', q === next && !touched && 'hint')}>
                {used.includes(q) && <Check size={15} strokeWidth={3} />}{SCRIPT[q].ask}
              </button>
            ))}
          </div>
          {msgs.length > 0 && (
            <button type="button" onClick={reset} className="mt-5 inline-flex items-center gap-2 rounded-full px-1 text-[15px] font-semibold text-white/80 hover:text-white">
              <RotateCcw size={16} /> Start over
            </button>
          )}
        </div>

        <div ref={ref} style={{ gridArea: 'phone' }} className="mx-auto w-full max-w-[290px] lg:max-w-none">
          <Phone time="9:12" dark>
            <div className="dv-chat">
              <div className="dv-chat-head">
                <ChevronLeft style={{ width: '6cqw', height: '6cqw' }} aria-hidden="true" />
                <span className="dv-avatar" style={{ background: '#d43f73', color: '#fff' }} aria-hidden="true">TT</span>
                <div className="min-w-0"><b className="block font-bold">Trendy Threads</b><small>{typing ? 'typing…' : 'Business account'}</small></div>
              </div>
              <div className="dv-wall" role="log" aria-live="polite" aria-label="Sample chat with the shop">
                <Bubble time="9:11 pm">Namaste! I’m the Trendy Threads assistant. Ask me about kurtas, sarees, delivery or bookings.</Bubble>
                {msgs.map((m) => {
                  const st = SCRIPT[m.node]
                  if (m.me) return <Bubble key={m.id} me time={m.time}>{fill(st.ask, m.slot)}</Bubble>
                  return (
                    <Bubble key={m.id} time={m.time} who={st.handoff ? undefined : 'AI agent'}>
                      {fill(st.reply, m.slot)}
                      {st.card && (
                        <span className="dv-card mt-[2cqw] block">
                          <span className={clsx('dv-pic block', st.card.pic)} />
                          <span className="block px-[1cqw] pb-[1.4cqw] pt-[2cqw]"><b className="block">{st.card.name}</b><span className="text-[3.5cqw] text-[#4b4b4b]">{st.card.sub}</span></span>
                          <InBtn onClick={() => ask(st.card!.next)} disabled={busy}>{st.card.cta}</InBtn>
                        </span>
                      )}
                      {st.slots && (
                        <span className="mt-[2.2cqw] flex flex-wrap gap-[1.6cqw]">
                          {st.slots.map((x) => <button key={x} type="button" className="dv-chip" disabled={busy} onClick={() => ask('book', true, x)}>{x}</button>)}
                        </span>
                      )}
                      {st.link && <InBtn>{st.link}</InBtn>}
                      {st.handoff && <span className="mt-[2cqw] flex items-center gap-[1.4cqw] rounded-[2.4cqw] bg-[#f1f1ec] px-[2.4cqw] py-[1.6cqw] text-[3.4cqw] font-semibold"><UserRound style={{ width: '4cqw', height: '4cqw' }} aria-hidden="true" />Priya joined the chat</span>}
                    </Bubble>
                  )
                })}
                {typing && <div className="dv-row in dv-new"><div className="dv-b"><Dots /><span className="sr-only">The shop is typing</span></div></div>}
              </div>
              <div className="dv-input" aria-hidden="true">
                <div className="dv-field"><span className="ph">Message</span></div>
                <span className="dv-send"><SendIcon /></span>
              </div>
            </div>
          </Phone>
        </div>

        <div style={{ gridArea: 'log' }} className="self-center">
          <div className="rounded-[28px] bg-white/[.07] p-6 ring-1 ring-white/15 md:p-7">
            <p className="flex items-center justify-between gap-3 text-[14px] font-semibold text-white/75">
              Behind the scenes
              <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold', typing ? 'bg-lime text-black' : 'bg-white/10 text-white/80')}>
                <span className={clsx('h-1.5 w-1.5 rounded-full', typing ? 'animate-pulse bg-black' : 'bg-lime')} />{typing ? 'Working' : 'Ready'}
              </span>
            </p>
            {current ? (
              <ol key={msgs.length} className="mt-5 space-y-3" aria-label={`What the AI agent did for: ${fill(SCRIPT[current].ask, slot)}`}>
                {SCRIPT[current].log.map((raw) => fill(raw, slot)).map((l, i) => (
                  <li key={l} className="mk-logline flex gap-3 text-[16px] leading-snug" style={{ animationDelay: `${i * 260}ms` }}>
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime text-black"><Check size={14} strokeWidth={3.5} /></span>{l}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-5 text-[16px] leading-relaxed text-white/75">{typing ? 'Reading the question and checking the shop’s catalog, hours and rules…' : 'Tap a question and watch each step the AI agent takes before it replies.'}</p>
            )}
            <p className="mt-6 border-t border-white/15 pt-4 text-[14px] leading-relaxed text-white/75">You choose what it can do: answer only, or also send payment links, book slots and hand chats to your team.</p>
            <p className="mt-2 text-[14px] text-white/75">Sample shop and sample answers. Nothing you tap is sent anywhere.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function Bubble({ me, who, time, children }: { me?: boolean; who?: string; time: string; children: ReactNode }) {
  return (
    <div className={clsx('dv-row dv-new', me ? 'out' : 'in')}>
      <div className="dv-b">
        {who && <span className="who">{who}</span>}
        {children}
        <span className="t">{time}{me && <CheckCheck className="ml-[.8cqw] inline" style={{ width: '3.6cqw', height: '3.6cqw', color: '#1f6fcf' }} aria-label="Read" />}</span>
      </div>
    </div>
  )
}

function InBtn({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  if (!onClick) return <span className="dv-btnrow mt-[1.6cqw]">{children}</span>
  return <button type="button" className="dv-btnrow mt-[1.6cqw] w-full hover:bg-[#f3f8f4]" onClick={onClick} disabled={disabled}>{children}</button>
}
