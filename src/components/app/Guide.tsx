// "How this page works": a short animated 3-step explainer under every app page title.
// It opens by itself the first time someone visits a page, then folds away behind a button.
import clsx from 'clsx'
import {
  BellRing, Bot, CalendarDays, ChartColumn, CheckCheck, CircleHelp, Clock, Database, FileText, IndianRupee, KeyRound, Lightbulb, MousePointerClick,
  Package, PenLine, Play, Plug, Repeat, Send, Settings, ShoppingCart, Sparkles, Tags, Inbox, UserPlus, UserRound, Users, Webhook, Workflow, X, Zap, type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'

interface Guide { name: string; steps: [LucideIcon, string, string][]; tip?: string; cta?: { label: string; to: string } }

const TWENTY_FOUR = 'You can send free-form messages for 24 hours after a customer’s last message. After that, WhatsApp only allows approved templates.'

export const GUIDES: Record<string, Guide> = {
  '/app': { name: 'Home', steps: [
    [Plug, 'Connect your number', 'Link your WhatsApp Business number through Meta. It takes about 10 minutes.'],
    [Sparkles, 'Teach the AI your shop', 'Add products, prices and the answers you give every day.'],
    [Zap, 'Switch on what you need', 'Welcome messages, follow-ups and bookings then run on their own.'],
  ], tip: 'The lime card at the top always shows the single most useful thing to do next.' },
  '/app/onboarding': { name: 'Connecting', steps: [
    [UserRound, 'Log in to Facebook', 'Use the account that manages your business.'],
    [Users, 'Pick a business portfolio', 'Choose one or create it. This is where Meta keeps your WhatsApp account.'],
    [CheckCheck, 'Verify the number', 'Meta sends a code by SMS or call. Your number is live once it’s verified.'],
  ], tip: 'Already on the WhatsApp Business app? Pick “Use my current number” to keep your chats and contacts.' },
  '/app/inbox': { name: 'the inbox', steps: [
    [Inbox, 'Chats arrive here', 'WhatsApp and Instagram messages land in one list, newest first.'],
    [Bot, 'Reply, or let the AI', 'With AI on, a chat is answered from your catalog and FAQs. Switch it off to take over.'],
    [CheckCheck, 'Assign and resolve', 'Give a chat to a teammate, leave private notes, and resolve it when done.'],
  ], tip: TWENTY_FOUR },
  '/app/contacts': { name: 'contacts', steps: [
    [UserPlus, 'Bring people in', 'Import a CSV or connect a store. Chats add new contacts on their own.'],
    [Tags, 'Tag and stage them', 'Tags like VIP or Wedding, and stages from New to Won.'],
    [Send, 'Act on a group', 'Select contacts to broadcast to them, tag them or follow up.'],
  ], tip: 'Only message people who opted in. Anyone who replies STOP is skipped automatically.' },
  '/app/broadcasts': { name: 'broadcasts', steps: [
    [FileText, 'Pick an approved template', 'Broadcasts use templates Meta has approved.'],
    [Users, 'Choose who gets it', 'Filter by tag, stage or source. Opted-out contacts are always skipped.'],
    [ChartColumn, 'Send and watch results', 'Delivered, read, clicked and replies update live.'],
  ], tip: 'Meta charges per marketing message, passed through at cost. You see the estimate before you send.', cta: { label: 'Write a template first', to: '/app/templates' } },
  '/app/templates': { name: 'templates', steps: [
    [PenLine, 'Write the message', 'Add text, variables like {{1}} for a name, and buttons.'],
    [Clock, 'Meta reviews it', 'Usually within minutes, sometimes up to 24 hours.'],
    [Send, 'Use it anywhere', 'In broadcasts, follow-ups and replies after the 24-hour window.'],
  ], tip: 'Rejected? Open the template to see Meta’s reason, edit it and submit again.' },
  '/app/chatbots': { name: 'chatbots', steps: [
    [MousePointerClick, 'Choose a trigger', 'A keyword, a button tap or a customer’s first message.'],
    [Workflow, 'Add the steps', 'Questions, menus, AI answers, conditions and actions.'],
    [UserRound, 'Hand over when needed', 'The chat goes to your team with everything the bot learned.'],
  ] },
  '/app/chatbots/builder': { name: 'the builder', steps: [
    [MousePointerClick, 'Add steps from the left', 'Each step appears on the canvas. Drag it to arrange the flow.'],
    [PenLine, 'Click a step to edit it', 'Change the message, buttons or what happens next.'],
    [Play, 'Test, then go live', 'Try it in the test chat, switch Live on and save.'],
  ] },
  '/app/forms': { name: 'forms', steps: [
    [PenLine, 'Build the form', 'Add fields like name, date or a choice.'],
    [Send, 'Send it in a chat', 'It opens inside WhatsApp. No website needed.'],
    [Database, 'Answers save to the contact', 'They can also sync to Google Sheets or your CRM.'],
  ] },
  '/app/commerce': { name: 'catalog and orders', steps: [
    [Package, 'Add products', 'Name, price, photo link and stock.'],
    [ShoppingCart, 'Customers order in chat', 'The AI or your team sends products and carts.'],
    [IndianRupee, 'Get paid', 'Payment links mark the order paid as soon as the customer pays.'],
  ], tip: 'Connect Razorpay in Integrations to create payment links.', cta: { label: 'Open Integrations', to: '/app/integrations' } },
  '/app/automations': { name: 'auto follow-ups', steps: [
    [Zap, 'Pick a recipe', 'Welcome, away, abandoned cart, order updates and more.'],
    [Clock, 'Set when it goes out', 'Right away or after a delay. Add steps to make a sequence.'],
    [Repeat, 'It runs on its own', 'And stops when the customer replies, if you choose.'],
  ], tip: TWENTY_FOUR },
  '/app/bookings': { name: 'bookings', steps: [
    [Clock, 'Set your hours', 'Working days, times, slot length and services.'],
    [CalendarDays, 'Customers pick a slot', 'The AI offers only free slots, so nothing is double-booked.'],
    [BellRing, 'Reminders go out', 'The evening before, plus any follow-up you schedule from a chat.'],
  ] },
  '/app/analytics': { name: 'analytics', steps: [
    [CalendarDays, 'Pick a range', '7, 30 or 90 days.'],
    [IndianRupee, 'See what earns', 'Revenue from orders and payment links, and each broadcast’s funnel.'],
    [Users, 'Find what to improve', 'Team reply times, chatbot completion and where contacts come from.'],
  ] },
  '/app/integrations': { name: 'integrations', steps: [
    [Plug, 'Pick a tool', 'Store, payments, CRM, lead sources or automation apps.'],
    [KeyRound, 'Connect it once', 'Sign in or paste a key. It stays connected.'],
    [Zap, 'Messages go out on their own', 'New orders, leads and sheet rows send WhatsApp messages.'],
  ] },
  '/app/developers': { name: 'the API', steps: [
    [KeyRound, 'Create an API key', 'One key per system. Revoke it any time.'],
    [Send, 'Send from your system', 'One POST request sends a template or an OTP.'],
    [Webhook, 'Get events back', 'Webhooks tell you when messages are delivered, read or answered.'],
  ], tip: 'Keep keys secret. If one may have been shared, revoke it and create a new one.' },
  '/app/settings': { name: 'settings', steps: [
    [Settings, 'Your number', 'Quality rating, messaging limit and display name.'],
    [Users, 'Your team', 'Invite teammates and choose what each can do.'],
    [Bot, 'Hours, AI and plan', 'Business hours, saved replies, the AI agent and billing.'],
  ] },
}

export function guideKey(path: string) {
  if (/^\/app\/chatbots\/./.test(path)) return '/app/chatbots/builder'
  if (path.startsWith('/app/inbox')) return '/app/inbox'
  return path.replace(/\/$/, '') || '/app'
}

// one guide is open at a time; the open state is shared by the button and the panel
let openKey: string | null = null
const subs = new Set<() => void>()
const setOpenKey = (k: string | null) => { openKey = k; subs.forEach((f) => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const seenKey = (k: string) => `ww-guide-seen:${k}`
function seen(k: string) { try { return localStorage.getItem(seenKey(k)) === '1' } catch { return true } }
function markSeen(k: string) { try { localStorage.setItem(seenKey(k), '1') } catch { /* private mode: fine */ } }

function useGuide() {
  const { pathname } = useLocation()
  const key = guideKey(pathname)
  const guide = GUIDES[key]
  const open = useSyncExternalStore(subscribe, () => openKey === key)
  return { key, guide, open, toggle: () => setOpenKey(open ? null : key), close: () => setOpenKey(null) }
}

export function GuideToggle({ compact }: { compact?: boolean }) {
  const { guide, open, toggle } = useGuide()
  if (!guide) return null
  return (
    <button type="button" onClick={toggle} aria-expanded={open} aria-controls="page-guide"
      className={clsx('inline-flex items-center gap-2 rounded-full font-semibold transition-colors duration-200', compact ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]', open ? 'bg-lime text-black' : 'bg-white text-ink ring-1 ring-[#d6d6ce] hover:ring-black')}>
      <CircleHelp size={compact ? 16 : 18} />{compact ? 'Help' : 'How it works'}
    </button>
  )
}

/** The panel. `floating` shows it over full-height pages (inbox, builder) instead of in the flow. */
export function GuidePanel({ floating }: { floating?: boolean }) {
  const { key, guide, open, close } = useGuide()
  const [active, setActive] = useState(0)
  useEffect(() => {
    if (guide && !seen(key)) { markSeen(key); setOpenKey(key) }
  }, [key, guide])
  useEffect(() => {
    if (!open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setActive(0)
    const t = window.setInterval(() => setActive((a) => (a + 1) % 3), 2600)
    return () => window.clearInterval(t)
  }, [open, key])
  if (!guide) return null
  const body = (
    <div id="page-guide" role="region" aria-label={`How ${guide.name} works`} className={clsx('ww-guide relative rounded-[24px] bg-white p-5 md:p-6', floating ? 'shadow-2xl ring-1 ring-black/10' : 'ring-1 ring-[#e6e6df]')}>
      <div className="flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-lime px-3 py-1 text-[13px] font-bold">How {guide.name} works</p>
        <button type="button" onClick={close} className="grid h-9 w-9 place-items-center rounded-full bg-mist text-ink-2 transition-colors hover:bg-black hover:text-white" aria-label="Close the guide"><X size={17} /></button>
      </div>
      <ol className="relative mt-5 grid gap-4 md:grid-cols-3 md:gap-6">
        <span aria-hidden="true" className="absolute left-[22px] right-[calc(33%-22px)] top-[22px] hidden h-[3px] rounded-full bg-[#ececE5] md:block">
          <span className="block h-full rounded-full bg-black transition-[width] duration-700 ease-out" style={{ width: `${(active / 2) * 100}%` }} />
        </span>
        {guide.steps.map(([Icon, title, text], i) => (
          <li key={title} className={clsx('ww-step relative flex gap-3 md:block', i === active && 'on', open && 'in')} style={{ transitionDelay: open ? `${120 + i * 110}ms` : '0ms' }}>
            <span className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors duration-500">
              <Icon size={20} />
            </span>
            <span className="block md:mt-4">
              <span className="block text-[13px] font-bold text-ink-3">Step {i + 1}</span>
              <span className="block text-[18px] font-bold leading-snug">{title}</span>
              <span className="mt-1 block text-[15px] leading-snug text-ink-2">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      {(guide.tip || guide.cta) && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          {guide.tip && <p className="flex max-w-3xl gap-2.5 text-[15px] text-ink-2"><Lightbulb size={18} className="mt-0.5 shrink-0 text-black" />{guide.tip}</p>}
          {guide.cta && <Link to={guide.cta.to} onClick={close} className="inline-flex h-10 items-center rounded-full bg-black px-4 text-sm font-semibold text-white hover:bg-leaf-2">{guide.cta.label}</Link>}
        </div>
      )}
    </div>
  )
  if (floating) return open ? <div className="anim-sheet absolute right-4 top-16 z-40 w-[min(760px,calc(100%-32px))]">{body}</div> : null
  return <div className={clsx('ww-guide-wrap', open && 'open')} inert={!open}><div><div className="pt-5">{body}</div></div></div>
}
