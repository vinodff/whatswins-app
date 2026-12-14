// The six micro-stories on the home page. Each one is a short loop of beats on a phone or laptop;
// the last beat always shows what the business gets. Names, shops and amounts are sample data.
import clsx from 'clsx'
import { Check, CheckCheck, ChevronLeft, Pause, Play, StickyNote } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { BagIcon, CalIcon, ChatIcon, Confetti, CountUp, Dots, In, Laptop, Phone, Pop, SendIcon, Tap, Typer, WinsIcon } from './devices'
import { useStory, useTilt, type StoryState } from './motion'

/** Progress segments, a caption for the current beat, pause and jump-to-step. Makes every story readable. */
function StoryBar({ s, captions }: { s: StoryState; captions: string[] }) {
  const n = captions.length
  return (
    <div className="dv-ctrl">
      <div className="flex items-center gap-2.5">
        {!s.reduced && (
          <button type="button" className="dv-play" onClick={s.toggle} aria-label={s.paused ? 'Play this story' : 'Pause this story'}>
            {s.paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
          </button>
        )}
        <div className="flex min-w-0 flex-1 gap-1">
          {captions.map((c, i) => (
            <button key={i} type="button" className="dv-seg" onClick={() => s.go(i)} aria-label={`Step ${i + 1} of ${n}: ${c}`} aria-current={s.beat === i ? 'step' : undefined}>
              <span className="track">
                <i key={i === s.beat ? `${s.cycle}-${s.beat}-${s.playing}` : i} className={clsx((i < s.beat || s.fading) && 'done', i === s.beat && !s.fading && (s.playing ? 'run' : 'hold'))} style={{ '--dur': `${s.durations[i]}ms` } as CSSProperties} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <p className="dv-caption" aria-hidden="true"><span key={`${s.cycle}-${s.beat}`}>{captions[s.beat]}</span></p>
    </div>
  )
}

/** Wraps a story: the device is decorative for screen readers, the summary says what it shows,
 *  and the bar underneath lets anyone pause it or step through it. */
function Story({ s, label, captions, children, className }: { s: StoryState; label: string; captions: string[]; children: ReactNode; className?: string }) {
  return (
    <figure ref={s.ref as React.Ref<HTMLElement>} className={clsx('m-0', className)}>
      <div aria-hidden="true">{children}</div>
      <StoryBar s={s} captions={captions} />
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  )
}

function Notif({ icon, app, when = 'now', title, children }: { icon: ReactNode; app: string; when?: string; title: string; children?: ReactNode }) {
  return (
    <div style={{ paddingBottom: '2.2cqw' }}>
      <div className="dv-notif relative">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="meta"><span>{app}</span><span>{when}</span></div>
          <b className="block">{title}</b>
          {children && <span className="block">{children}</span>}
        </div>
      </div>
    </div>
  )
}

function ChatHead({ initials, name, sub, tone }: { initials: string; name: string; sub: string; tone: string }) {
  return (
    <div className="dv-chat-head">
      <ChevronLeft style={{ width: '6cqw', height: '6cqw' }} />
      <span className="dv-avatar" style={{ background: tone, color: '#fff' }}>{initials}</span>
      <div className="min-w-0"><b className="block font-bold">{name}</b><small>{sub}</small></div>
    </div>
  )
}

function Bubble({ out, who, time, children, read }: { out?: boolean; who?: string; time: string; children: ReactNode; read?: boolean }) {
  return (
    <div className={clsx('dv-row', out ? 'out' : 'in')}>
      <div className="dv-b">
        {who && <span className="who">{who}</span>}
        {children}
        <span className="t">{time}{out && <CheckCheck className="ml-[.8cqw] inline" style={{ width: '3.6cqw', height: '3.6cqw', color: read ? '#1f6fcf' : '#6b7570' }} />}</span>
      </div>
    </div>
  )
}

function Composer({ text, typing, done }: { text: string; typing: boolean; done: boolean }) {
  const empty = !typing && !done
  return (
    <div className="dv-input">
      <div className="dv-field">{empty ? <span className="ph">Message</span> : <span><Typer text={text} typing={typing} done={done} /></span>}</div>
      <span className="dv-send"><SendIcon /></span>
    </div>
  )
}

function LockButtons() {
  const b = 'absolute bottom-[9cqw] grid h-[12cqw] w-[12cqw] place-items-center rounded-full bg-white/15 backdrop-blur'
  return (
    <>
      <span className={clsx(b, 'left-[9cqw]')}><svg viewBox="0 0 24 24" width="45%" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><path d="M8 3h8l-1 6H9zM9 9l1 12h4l1-12" /></svg></span>
      <span className={clsx(b, 'right-[9cqw]')}><svg viewBox="0 0 24 24" width="45%" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></svg></span>
    </>
  )
}

/* ───────────── Hero: an order paid while the owner slept ───────────── */

const HERO = [1000, 2300, 2300, 2100, 1900, 4400]
const HERO_CAP = ['2:14 am. The shop is closed.', 'Ananya asks about a kurta', 'The AI agent replies in 6 seconds', 'She taps Pay on the link', 'Morning. You wake up.', 'Paid overnight: ₹4,350 across 3 orders']

export function HeroStory() {
  const s = useStory(HERO)
  const { beat, cycle, fading } = s
  const tilt = useTilt<HTMLDivElement>(6)
  const morning = beat >= 4
  const time = morning ? '8:00' : '2:14'
  return (
    <Story s={s} captions={HERO_CAP} label="A customer asks for a kurta at 2:14 am. The AI agent replies in 6 seconds with a photo, price and payment link, she pays, and at 8 am the owner sees ₹1,450 received, with ₹4,350 paid overnight.">
      <div ref={tilt} className="will-change-transform">
      <Phone time={time} buzz={beat === 1} fading={fading}>
        <div key={cycle} className="dv-lock">
          <div className="dv-sky night" />
          <div className="dv-sky dawn" style={{ opacity: morning ? 1 : 0 }} />
          <div className="dv-date">Sunday, 13 December</div>
          <div className="dv-clock"><span key={time}>{time}</span></div>
          <div className="dv-stack" style={{ opacity: beat >= 5 ? 0 : 1, transition: 'opacity .35s' }}>
            <In on={beat >= 3}><Notif icon={<WinsIcon />} app="ConvoWins" title="Ananya tapped Pay">UPI payment of ₹1,450 in progress</Notif></In>
            <In on={beat >= 2}><Notif icon={<WinsIcon />} app="ConvoWins" title="AI agent replied in 6 sec">Sent the photo, ₹1,450 and a payment link</Notif></In>
            <In on={beat >= 1}><Notif icon={<ChatIcon />} app="WhatsApp" when={beat >= 2 ? '1m ago' : 'now'} title="Ananya Reddy">Blue kurta M size undaa? Price entha?</Notif></In>
          </div>
          <LockButtons />
          <Pop on={beat >= 5} className={clsx('dv-win', beat >= 5 && 'dv-pulse')} style={{ top: '60cqw', transitionDelay: beat >= 5 ? '260ms' : '0ms' }}>
            <span className="lbl">Received · Order #1052</span>
            <span className="big">₹1,450</span>
            <span className="mt-[2.4cqw] flex items-center justify-between gap-[2cqw] rounded-[3cqw] bg-black px-[3.4cqw] py-[2.4cqw] text-[3.6cqw] font-semibold text-white">
              <span>Paid while you slept</span>
              <b className="text-[4.6cqw] text-lime"><CountUp to={4350} on={beat >= 5} prefix="₹" duration={1500} /></b>
            </span>
          </Pop>
        </div>
      </Phone>
      </div>
    </Story>
  )
}

/* ───────────── 1 of 5: AI agent sells from the catalog ───────────── */

const AGENT = [900, 2300, 1000, 1300, 2500, 1200, 2000, 4000]
const AGENT_CAP = ['A customer opens your chat', 'She asks in her own words', 'Sent at 9:12 pm', 'The AI agent checks your catalog', 'It sends a saree within her budget', 'She taps Buy now', 'A secure payment link arrives', 'Paid. Order #1061, no staff needed']
const AGENT_Q = 'Kanchi pattu saree undaa, 15k lopu?'

export function AgentStory({ active = true }: { active?: boolean }) {
  const s = useStory(AGENT, active)
  const { beat, cycle, fading } = s
  return (
    <Story s={s} captions={AGENT_CAP} label="A customer asks for a Kanchi silk saree under ₹15,000. The AI agent replies with a ₹12,499 saree card, she taps Buy now, gets a payment link and pays: order #1061, ₹12,499.">
      <Phone time="9:12" dark fading={fading}>
        <div key={cycle} className="dv-chat">
          <ChatHead initials="SL" name="Sri Lakshmi Silks" sub="Business account" tone="#9b1b52" />
          <div className="dv-wall">
            <span className="dv-daychip">Today</span>
            <In on={beat >= 2}><Bubble out time="9:12 pm" read={beat >= 4}>{AGENT_Q}</Bubble></In>
            <In on={beat === 3}><div className="dv-row in"><div className="dv-b"><Dots /></div></div></In>
            <In on={beat >= 4}>
              <Bubble who="AI agent" time="9:12 pm">
                Undi andi! Mee budget lo best pick:
                <div className="dv-card mt-[2cqw]">
                  <div className="dv-pic saree" />
                  <div className="px-[1cqw] pt-[2cqw] pb-[1.4cqw]"><b className="block">Kanchipuram silk saree</b><span className="text-[3.5cqw] text-[#4b4b4b]">Pure zari border · ₹12,499</span></div>
                  <div className="dv-btnrow relative">Buy now<Tap on={beat === 5} /></div>
                </div>
              </Bubble>
            </In>
            <In on={beat >= 6}>
              <Bubble who="AI agent" time="9:13 pm">
                Payment link for ₹12,499. UPI, cards and netbanking work.
                <div className="dv-btnrow mt-[1.6cqw]">Pay ₹12,499</div>
              </Bubble>
            </In>
          </div>
          <Composer text={AGENT_Q} typing={beat === 1} done={false} />
          <Pop on={beat >= 7} className="dv-win" style={{ top: '34cqw' }}>
            <span className="lbl">Paid · Order #1061</span>
            <span className="big">₹12,499</span>
            <span className="mt-[1.6cqw] block text-[3.6cqw] font-semibold">Sold by the AI agent at 9:13 pm</span>
          </Pop>
          <Confetti on={beat >= 7} />
        </div>
      </Phone>
    </Story>
  )
}

/* ───────────── 2 of 5: bookings fill themselves ───────────── */

const BOOK = [800, 2200, 1000, 2200, 1300, 2600, 2700, 4000]
const BOOK_CAP = ['A bride-to-be messages the salon', 'She asks for a Saturday slot', 'Sent at 4:05 pm', 'The AI shows only the free slots', 'She picks 11:00 am', 'Booked. No double booking possible.', 'A reminder goes out the evening before', '17 bookings this week, all on WhatsApp']
const BOOK_Q = 'Saturday bridal trial ki slot undaa?'

export function BookingStory({ active = true }: { active?: boolean }) {
  const s = useStory(BOOK, active)
  const { beat, cycle, fading } = s
  const lock = beat >= 6
  return (
    <Story s={s} captions={BOOK_CAP} label="A customer asks for a Saturday bridal trial. The AI shows free slots, she picks 11:00 am, the booking is confirmed for Sat 19 Dec, a reminder arrives the evening before, and the salon has 17 bookings this week.">
      <Phone time={lock ? '6:00' : '4:05'} dark={!lock} buzz={beat === 6} fading={fading}>
        <div key={cycle}>
          <div className="dv-chat">
            <ChatHead initials="GS" name="Glow Studio" sub="Business account" tone="#5b3cc4" />
            <div className="dv-wall">
              <span className="dv-daychip">Today</span>
              <In on={beat >= 2}><Bubble out time="4:05 pm" read={beat >= 3}>{BOOK_Q}</Bubble></In>
              <In on={beat >= 3}>
                <Bubble who="AI agent" time="4:05 pm">
                  Saturday, 19 Dec lo free slots:
                  <span className="mt-[2.2cqw] flex flex-wrap gap-[1.6cqw]">
                    <span className="dv-chip">10:00 am</span>
                    <span className={clsx('dv-chip relative', beat >= 4 && 'picked')}>11:00 am<Tap on={beat === 4} /></span>
                    <span className="dv-chip">12:00 pm</span>
                  </span>
                </Bubble>
              </In>
            </div>
            <Composer text={BOOK_Q} typing={beat === 1} done={false} />
            <div className={clsx('dv-scrim', beat === 5 && 'on')} />
            <div className={clsx('dv-sheet', beat === 5 && 'on')}>
              <div className="dv-grab" />
              <span className="mb-[3cqw] grid h-[13cqw] w-[13cqw] place-items-center rounded-full bg-lime"><Check style={{ width: '7cqw', height: '7cqw' }} strokeWidth={3} /></span>
              <span className="block text-[3.4cqw] font-bold uppercase tracking-[.1em]">Booked</span>
              <span className="mt-[1cqw] block text-[9cqw] font-[820] uppercase leading-[.9] [font-stretch:64%]">Bridal trial</span>
              <span className="mt-[2.4cqw] block text-[4.4cqw] font-semibold">Sat 19 Dec, 11:00 am</span>
              <span className="block text-[3.8cqw] text-[#4b4b4b]">Glow Studio, Benz Circle</span>
              <span className="mt-[3cqw] block rounded-[3cqw] bg-[#f1f1ec] px-[3cqw] py-[2.2cqw] text-[3.5cqw]">We’ll remind you the evening before.</span>
            </div>
          </div>
          <div className={clsx('dv-lock dv-fade', lock && 'on')}>
            <div className="dv-sky dusk" />
            <div className="dv-date">Friday, 18 December</div>
            <div className="dv-clock"><span>6:00</span></div>
            <LockButtons />
            <div className="dv-stack">
              <In on={beat >= 6}><Notif icon={<CalIcon />} app="Glow Studio" title="Bridal trial tomorrow, 11:00 am">Reply 1 to confirm or 2 to pick another time.</Notif></In>
            </div>
            <Pop on={beat >= 7} className="dv-win" style={{ top: '96cqw' }}>
              <span className="lbl">Bookings this week</span>
              <span className="big"><CountUp to={17} on={beat >= 7} duration={1100} /></span>
              <span className="mt-[1.6cqw] block text-[3.6cqw] font-semibold">Each one with a reminder, none double-booked</span>
            </Pop>
          </div>
        </div>
      </Phone>
    </Story>
  )
}

/* ───────────── 3 of 5: auto follow-up recovers a cart ───────────── */

const FOLLOW = [1000, 2400, 1100, 2500, 1100, 1900, 4000]
const FOLLOW_CAP = ['6:40 pm. A cart sits unpaid.', 'ConvoWins sends a friendly reminder', 'She taps it', 'Her cart opens right in the chat', 'She pays ₹2,499', 'Order #1067 placed', '₹48,200 recovered this month']

export function FollowupStory({ active = true }: { active?: boolean }) {
  const s = useStory(FOLLOW, active)
  const { beat, cycle, fading } = s
  const open = beat >= 3
  return (
    <Story s={s} captions={FOLLOW_CAP} label="At 6:40 pm a customer gets a reminder about the 2 items worth ₹2,499 left in her cart. She taps it, sees her cart in the chat, pays, and order #1067 is placed. The shop has recovered ₹48,200 this month.">
      <Phone time="6:40" dark={open} buzz={beat === 1} fading={fading}>
        <div key={cycle}>
          <div className="dv-lock">
            <div className="dv-sky dusk" />
            <div className="dv-date">Wednesday, 16 December</div>
            <div className="dv-clock"><span>6:40</span></div>
            <LockButtons />
            <div className="dv-stack">
              <In on={beat >= 1}>
                <div className="relative">
                  <Notif icon={<BagIcon />} app="Trendy Threads" title="You left 2 items in your cart">Blue cotton kurta and 1 more, ₹2,499. Tap to finish your order.</Notif>
                  <Tap on={beat === 2} />
                </div>
              </In>
            </div>
          </div>
          <div className={clsx('dv-chat dv-fade', open && 'on')}>
            <ChatHead initials="TT" name="Trendy Threads" sub="Business account" tone="#d43f73" />
            <div className="dv-wall" style={{ justifyContent: 'flex-start' }}>
              <span className="dv-daychip">Today</span>
              <Bubble who="Auto follow-up" time="6:40 pm">Hi Sowmya, your cart is saved. Finish your order in one tap.</Bubble>
            </div>
            <Composer text="" typing={false} done={false} />
            <div className={clsx('dv-scrim', open && 'on')} />
            <div className={clsx('dv-sheet', open && 'on')}>
              <div className="dv-grab" />
              {beat < 5 ? (
                <>
                  <span className="block text-[3.4cqw] font-bold uppercase tracking-[.1em]">Your cart</span>
                  {[['kurta', 'Blue cotton kurta, M', '₹1,450'], ['dupatta', 'Mustard dupatta', '₹1,049']].map(([pic, name, price]) => (
                    <span key={name} className="mt-[2.6cqw] flex items-center gap-[3cqw] text-[4cqw]">
                      <span className={clsx('dv-pic h-[12cqw] w-[12cqw] shrink-0', pic)} style={{ aspectRatio: 'auto' }} />
                      <span className="flex-1">{name}</span><b>{price}</b>
                    </span>
                  ))}
                  <span className="mt-[3cqw] flex justify-between border-t border-[#e2e2dc] pt-[2.6cqw] text-[4.4cqw] font-bold"><span>Total</span><span>₹2,499</span></span>
                  <span className="relative mt-[3.4cqw] flex h-[12cqw] items-center justify-center rounded-full bg-[#157a4a] text-[4.2cqw] font-bold text-white">Pay ₹2,499<Tap on={beat === 4} /></span>
                </>
              ) : (
                <div className="dv-pop on">
                  <span className="mb-[3cqw] grid h-[13cqw] w-[13cqw] place-items-center rounded-full bg-lime"><Check style={{ width: '7cqw', height: '7cqw' }} strokeWidth={3} /></span>
                  <span className="block text-[3.4cqw] font-bold uppercase tracking-[.1em]">Order placed</span>
                  <span className="mt-[1cqw] block text-[9cqw] font-[820] uppercase leading-[.9] [font-stretch:64%]">#1067</span>
                  <span className="mt-[2cqw] block text-[4cqw] text-[#4b4b4b]">₹2,499 paid. Arriving Friday.</span>
                </div>
              )}
            </div>
            <Pop on={beat >= 6} className="dv-win" style={{ top: '34cqw' }}>
              <span className="lbl">Recovered this month</span>
              <span className="big"><CountUp to={48200} on={beat >= 6} prefix="₹" duration={1500} /></span>
              <span className="mt-[1.6cqw] block text-[3.6cqw] font-semibold">From carts people walked away from</span>
            </Pop>
          </div>
        </div>
      </Phone>
    </Story>
  )
}

/* ───────────── laptop pieces ───────────── */

function Side({ act }: { act: number }) {
  return <div className="dv-side"><i className="logo" />{[0, 1, 2, 3, 4].map((i) => <i key={i} className={clsx(i === act && 'act')} />)}</div>
}

/* ───────────── 4 of 5: broadcast to repeat buyers ───────────── */

const CAST = [900, 2400, 1400, 1200, 1300, 1300, 1300, 4000]
const CAST_CAP = ['Plan a festival offer', 'Write the message once', 'Pick repeat buyers: 4,812 people', 'Send', '4,790 delivered', '3,960 read it', '1,104 tapped through to shop', '212 orders, ₹3,84,000 in sales']
const CAST_MSG = 'Sankranti sale! 20% off on all sarees till Sunday. Tap to shop.'

export function BroadcastStory({ active = true }: { active?: boolean }) {
  const s = useStory(CAST, active)
  const { beat, cycle, fading } = s
  const sent = beat >= 3
  const rows: [string, number, string, number][] = [['Delivered', 4790, '99.5%', 4], ['Read', 3960, '82%', 5], ['Clicked', 1104, '23%', 6]]
  return (
    <Story s={s} captions={CAST_CAP} label="A shop types a Sankranti sale message, picks 4,812 repeat buyers and sends. 4,790 are delivered, 3,960 read and 1,104 click, bringing 212 orders worth ₹3,84,000.">
      <Laptop fading={fading} pan={beat >= 4 ? 1 : 0.12} wide={beat >= 7}>
        <div key={cycle} className="dv-dash">
          <Side act={1} />
          <div className="dv-main">
            <div className="flex items-center justify-between"><span className="dv-h">New broadcast</span><span className="dv-pill bg-[#ececE6]">{sent ? 'Sent to 4,812' : 'Draft'}</span></div>
            <div className="mt-[2.4cqw] grid grid-cols-[1.15fr_1fr] gap-[2.4cqw]">
              <div className="dv-panel">
                <span className="dv-cap">Message</span>
                <div className="mt-[1cqw] min-h-[12cqw] rounded-[1.2cqw] bg-[#f4f4ef] p-[1.6cqw] text-[2.4cqw] leading-snug">
                  {beat === 0 ? <span className="text-[#66665f]">Write your offer…</span> : <Typer text={CAST_MSG} typing={beat === 1} done={beat >= 2} speed={30} />}
                </div>
                <span className="dv-cap mt-[2cqw] block">Audience</span>
                <div className="mt-[1cqw] flex min-h-[5cqw] items-center">
                  {beat < 2 ? <span className="text-[#66665f]">Choose who gets it</span> : (
                    <span className="dv-pill dv-pop on bg-black text-white">Repeat buyers <b className="text-lime">4,812</b></span>
                  )}
                </div>
                <div className="mt-[2cqw] flex justify-end"><span className={clsx('dv-lbtn relative', beat === 3 && 'pressed')}>{sent ? 'Sent' : 'Send now'}<Tap on={beat === 3} small /></span></div>
              </div>
              <div className="dv-panel">
                <span className="dv-cap">Results, live</span>
                {!sent && <p className="mt-[3cqw] text-[2.2cqw] text-[#565650]">Delivered, read and clicked counts appear here as they happen.</p>}
                {sent && rows.map(([label, n, pct, at]) => (
                  <div key={label} className="mt-[2cqw]">
                    <div className="flex items-baseline justify-between"><span className="font-semibold">{label}</span><b className="text-[2.8cqw]"><CountUp to={n} on={beat >= at} duration={1000} /></b></div>
                    <div className={clsx('dv-bar mt-[.6cqw]', label === 'Clicked' && 'lime', beat >= at && 'on')}><i style={{ '--w': pct } as CSSProperties} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <Pop on={beat >= 7} className="dv-lwin" style={{ left: '12cqw', right: '3.2cqw' }}>
            <span className="flex items-end justify-between gap-[2cqw]">
              <span><span className="lbl">Orders from one message</span><span className="big"><CountUp to={212} on={beat >= 7} duration={1100} /></span></span>
              <span className="text-right"><span className="lbl">Sales</span><span className="big"><CountUp to={384000} on={beat >= 7} prefix="₹" duration={1400} /></span></span>
            </span>
          </Pop>
        </div>
      </Laptop>
    </Story>
  )
}

/* ───────────── 5 of 5: team inbox, auto-assigned ───────────── */

const INBOX = [800, 850, 850, 1200, 1800, 1800, 1800, 1500, 4000]
const INBOX_CAP = ['Opening time. The inbox is clear.', 'A chat comes in', 'Then another', 'And another', 'Each one is assigned on its own', 'Priya replies to Sowmya', 'She leaves Arjun a private note', 'Chats marked done', 'Nothing left unanswered']
const CHATS = [
  { at: 1, name: 'Rahul Menon', text: 'Order #1049 eppudu vastundi?', who: 'P', tone: '#2e6fd8', agent: '#000' },
  { at: 2, name: 'Sowmya', text: '40 pieces bulk order chestara?', who: 'A', tone: '#d43f73', agent: '#b8f000' },
  { at: 3, name: 'Karthik', text: 'Size exchange possible aa?', who: 'P', tone: '#5b3cc4', agent: '#000' },
]

export function InboxStory({ active = true }: { active?: boolean }) {
  const s = useStory(INBOX, active)
  const { beat, cycle, fading } = s
  const unassigned = beat >= 4 ? 0 : Math.min(beat, 3)
  return (
    <Story s={s} captions={INBOX_CAP} label="Three customer chats arrive on one number and are assigned to Priya and Arjun automatically. Priya replies, leaves a private note for Arjun and marks the chat resolved. Unanswered chats: 0, first reply in 2 minutes.">
      <Laptop fading={fading} pan={beat >= 5 ? 1 : 0.12} wide={beat >= 8}>
        <div key={cycle} className="dv-dash">
          <Side act={0} />
          <div className="dv-main grid grid-cols-[1fr_1.2fr] gap-[2.4cqw]">
            <div className="min-w-0">
              <div className="flex items-center justify-between"><span className="dv-h">Inbox</span><span className={clsx('dv-pill', unassigned ? 'bg-black text-white' : 'bg-lime')}>Unassigned {unassigned}</span></div>
              <div className="mt-[1.6cqw]">
                {beat === 0 && <p className="pt-[2cqw] text-[#565650]">All caught up</p>}
                {[...CHATS].reverse().map((c) => (
                  <In key={c.name} on={beat >= c.at}>
                    <div className={clsx('mb-[1.2cqw] flex items-center gap-[1.4cqw] rounded-[1.6cqw] p-[1.4cqw]', c.name === 'Sowmya' && beat >= 4 ? 'bg-white shadow-[0_0_0_.2cqw_#000]' : 'bg-white shadow-[0_0_0_.2cqw_#e4e4de]')}>
                      <span className="dv-mini-av text-white" style={{ background: c.tone }}>{c.name[0]}</span>
                      <span className="min-w-0 flex-1"><b className="block truncate">{c.name}</b><span className="block truncate text-[#565650]">{c.text}</span></span>
                      {beat >= 7 ? <span className="dv-pill dv-pop on bg-[#ececE6]"><Check style={{ width: '2cqw', height: '2cqw' }} strokeWidth={3} />Done</span>
                        : <span className={clsx('dv-mini-av dv-pop', beat >= 4 && 'on')} style={{ background: c.agent, color: c.agent === '#000' ? '#fff' : '#000' }}>{c.who}</span>}
                    </div>
                  </In>
                ))}
              </div>
            </div>
            <div className="dv-panel flex min-w-0 flex-col">
              <div className="flex items-center justify-between gap-[1cqw] border-b border-[#ececE6] pb-[1.2cqw]">
                <b>Sowmya</b>
                <span className="dv-pill bg-[#ececE6]">{beat >= 4 ? 'Assigned to Arjun' : 'New'}</span>
              </div>
              <div className="flex flex-1 flex-col justify-end gap-[1.2cqw] pt-[1.4cqw]">
                <In on={beat >= 2}><div className="max-w-[85%] rounded-[1.4cqw] bg-[#f1f1ec] px-[1.6cqw] py-[1.1cqw]">40 pieces bulk order chestara?</div></In>
                <In on={beat >= 5}><div className="ml-auto max-w-[85%] rounded-[1.4cqw] bg-[#d9fdd3] px-[1.6cqw] py-[1.1cqw]"><b className="block text-[1.9cqw] text-[#0f6b3f]">Priya</b>Tappakunda! Bulk price list ippude pampistanu.</div></In>
                <In on={beat >= 6}><div className="flex gap-[1cqw] rounded-[1.4cqw] bg-[#fff1b8] px-[1.6cqw] py-[1.1cqw]"><StickyNote className="shrink-0" style={{ width: '2.4cqw', height: '2.4cqw' }} /><span><b>Private note:</b> Arjun, please share the 40-piece rate today.</span></div></In>
              </div>
            </div>
          </div>
          <Pop on={beat >= 8} className="dv-lwin" style={{ left: '12cqw', right: '3.2cqw' }}>
            <span className="flex items-end justify-between gap-[2cqw]">
              <span><span className="lbl">Unanswered chats</span><span className="big">0</span></span>
              <span className="text-right"><span className="lbl">First reply</span><span className="big"><CountUp to={2} on={beat >= 8} duration={700} suffix=" min" /></span></span>
            </span>
          </Pop>
        </div>
      </Laptop>
    </Story>
  )
}
