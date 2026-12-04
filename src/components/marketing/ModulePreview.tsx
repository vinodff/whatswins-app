import clsx from 'clsx'
import { Bot, Calendar, CircleUser, IndianRupee, MessageSquareText, Send, ShoppingCart, Tag, Timer, UserCheck } from 'lucide-react'
import { Ticks } from '../ui'

// Small, static pictures of each module, drawn with the same parts as the real dashboard.

const Row = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={clsx('flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 shadow-sm', className)}>{children}</div>
)

export function ModulePreview({ k }: { k: string }) {
  switch (k) {
    case 'inbox':
      return (
        <div className="grid gap-2">
          {[['Sowmya Reddy', 'Maroon options under ₹8,000?', 'Priya', 2, 'WhatsApp'], ['Ravi Teja', 'Is COD available for Guntur?', 'Unassigned', 1, 'WhatsApp'], ['Anusha Devi', 'Do you have this in green?', 'Ramesh', 3, 'Instagram']].map(([n, m, a, u, ch]) => (
            <Row key={n as string}>
              <CircleUser className="text-ink-3" size={28} />
              <div className="flex-1 leading-tight">
                <div className="flex justify-between gap-2"><b>{n}</b><span className="text-[13px] text-ink-3">{ch}</span></div>
                <div className="truncate text-sm text-ink-2">{m}</div>
                <div className="mt-1 text-[13px] text-ink-3">Assigned: {a}</div>
              </div>
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-leaf px-1.5 text-[13px] font-bold text-white">{u}</span>
            </Row>
          ))}
          <div className="rounded-xl bg-white/70 px-3 py-2 text-sm text-ink-2">Type <b>/cod</b> to insert a saved reply</div>
        </div>
      )
    case 'broadcasts':
      return (
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between"><b>Diwali silk launch</b><span className="text-sm text-leaf font-semibold">Completed</span></div>
          <div className="mt-3 space-y-2.5">
            {[['Sent', 4791, 99], ['Delivered', 4702, 97], ['Read', 3988, 83], ['Replied', 712, 15]].map(([l, v, p]) => (
              <div key={l as string}>
                <div className="flex justify-between text-sm"><span>{l}</span><span className="tabular-nums text-ink-2">{(v as number).toLocaleString('en-IN')} ({p}%)</span></div>
                <div className="mt-1 h-2 rounded-full bg-mist"><div className={clsx('h-2 rounded-full', l === 'Read' ? 'bg-tick' : 'bg-leaf')} style={{ width: `${p}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[13px] text-ink-3">Audience: tags VIP and Silk buyer, 4,820 contacts</div>
        </div>
      )
    case 'chatbots':
      return (
        <div className="grid gap-2">
          {[[MessageSquareText, 'Customer types "hi"', 'Trigger'], [Bot, 'Welcome menu with 3 buttons', 'Buttons'], [Tag, 'Tag as "Silk lead", save city', 'Action'], [UserCheck, 'Hand off to sales team', 'Handoff']].map(([I, t, kind], i) => {
            const Icon = I as typeof Bot
            return (
              <Row key={i} className="ml-[calc(var(--i)*12px)]">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-bubble text-forest"><Icon size={16} /></span>
                <span className="flex-1 text-[15px]">{t as string}</span>
                <span className="text-[13px] text-ink-3">{kind as string}</span>
              </Row>
            )
          })}
        </div>
      )
    case 'crm':
      return (
        <div className="grid grid-cols-3 gap-2 text-sm">
          {[['New', ['Harsha', 'Bhavana']], ['Qualified', ['Ravi', 'Naveen', 'Anusha']], ['Won', ['Lakshmi', 'Suresh']]].map(([col, names]) => (
            <div key={col as string} className="rounded-xl bg-white/70 p-2">
              <div className="mb-2 font-semibold">{col}</div>
              {(names as string[]).map((n) => <div key={n} className="mb-1.5 rounded-lg bg-white px-2 py-1.5 shadow-sm">{n}</div>)}
            </div>
          ))}
        </div>
      )
    case 'forms':
      return (
        <div className="mx-auto w-full max-w-xs rounded-xl bg-white p-4 shadow-sm">
          <b>Book a store visit</b>
          {['Full name', 'Preferred date', 'Looking for'].map((l, i) => (
            <div key={l} className="mt-3">
              <div className="text-[13px] text-ink-3">{l}</div>
              <div className="mt-1 flex items-center justify-between rounded-lg border border-line px-2.5 py-2 text-sm">{['Bhavana Rao', '8 Dec 2026', 'Bridal'][i]}{i === 1 && <Calendar size={14} className="text-ink-3" />}</div>
            </div>
          ))}
          <div className="mt-4 rounded-full bg-leaf py-2 text-center text-sm font-semibold text-white">Submit</div>
        </div>
      )
    case 'commerce':
      return (
        <div className="grid gap-2">
          <div className="grid grid-cols-3 gap-2">
            {[['#7a1f2b', '₹7,899'], ['#13706b', '₹3,299'], ['#c99a1c', '₹1,299']].map(([c, p]) => (
              <div key={c} className="rounded-xl bg-white p-1.5 shadow-sm"><div className="aspect-[4/5] rounded-lg" style={{ background: `linear-gradient(160deg,${c},${c}bb 60%,#e9c46a)` }} /><div className="mt-1 text-center text-sm font-semibold">{p}</div></div>
            ))}
          </div>
          <Row><ShoppingCart size={18} className="text-leaf" /><span className="flex-1 text-[15px]">Cart: 2 items</span><b className="tabular-nums">₹11,198</b></Row>
          <Row><IndianRupee size={18} className="text-tick" /><span className="flex-1 text-[15px]">Payment link sent</span><Ticks status="read" /></Row>
        </div>
      )
    case 'automations':
      return (
        <div className="grid gap-2">
          {[['Abandoned cart', '1 hour after checkout is left', true], ['Unpaid order', '2 hours, then 24 hours later', true], ['Away message', 'Outside 10 am – 8 pm', true], ['New Sheet row', 'Orders 2026 sheet', false]].map(([t, d, on]) => (
            <Row key={t as string}>
              <Timer size={18} className="text-ink-3" />
              <div className="flex-1 leading-tight"><div className="font-semibold">{t}</div><div className="text-sm text-ink-3">{d}</div></div>
              <span className={clsx('h-5 w-9 rounded-full p-0.5', on ? 'bg-leaf' : 'bg-[#cdd6d1]')}><span className={clsx('block h-4 w-4 rounded-full bg-white', on && 'translate-x-4')} /></span>
            </Row>
          ))}
        </div>
      )
    case 'analytics':
      return (
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex justify-between text-sm"><b>Revenue from WhatsApp</b><span className="text-ink-3">Last 8 weeks</span></div>
          <div className="mt-4 flex h-36 items-end gap-2">
            {[32, 41, 38, 52, 47, 63, 71, 88].map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className={clsx('w-full rounded-t-md', i === 7 ? 'bg-tick' : 'bg-leaf/70')} style={{ height: `${v}%` }} />
                <span className="text-[11px] text-ink-3">W{i + 1}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[13px] text-ink-3">Sample chart</div>
        </div>
      )
    default:
      return <Row><Send size={18} /> Preview</Row>
  }
}
