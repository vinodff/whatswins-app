// Ctrl+K (or ⌘K): jump to any page or common action by typing a few letters.
import clsx from 'clsx'
import { ArrowRight, CornerDownLeft, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWhatsApp } from '../../lib/whatsapp'
import { groups } from './nav'

interface Item { label: string; to: string; group: string; keys: string }

const ACTIONS: Item[] = [
  { label: 'Send a broadcast', to: '/app/broadcasts?new=1', group: 'Do something', keys: 'campaign blast offer sale message many' },
  { label: 'Create a message template', to: '/app/templates', group: 'Do something', keys: 'template approval meta new' },
  { label: 'Import contacts from a CSV', to: '/app/contacts', group: 'Do something', keys: 'upload excel csv customers leads' },
  { label: 'Build a chatbot', to: '/app/chatbots', group: 'Do something', keys: 'flow bot menu keyword auto reply' },
  { label: 'Add a product', to: '/app/commerce', group: 'Do something', keys: 'catalog item price stock shop' },
  { label: 'Set booking hours', to: '/app/bookings', group: 'Do something', keys: 'appointment slot calendar timing' },
  { label: 'Turn on an auto follow-up', to: '/app/automations', group: 'Do something', keys: 'automation welcome away cart reminder drip' },
  { label: 'Teach the AI agent', to: '/app/settings?tab=ai', group: 'Do something', keys: 'ai faq knowledge answers openai gemini' },
  { label: 'Invite a teammate', to: '/app/settings?tab=team', group: 'Do something', keys: 'team staff agent member user' },
  { label: 'Create an API key', to: '/app/developers', group: 'Do something', keys: 'developer api key token webhook' },
]

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const nav = useNavigate()
  const { primary, loading, error, rows } = useWhatsApp()
  const needsSetup = !loading && !error && !primary && !rows.some(a => a.status === 'pending')

  const items = useMemo(() => {
    const pages: Item[] = groups.flatMap((g) => g.items.map((it) => ({ label: it.label, to: it.to, group: 'Pages', keys: g.label })))
    const accountAction = {
      label: needsSetup ? 'Connect your WhatsApp number' : 'Manage WhatsApp numbers',
      to: needsSetup ? '/app/onboarding' : '/app/settings',
      group: 'Do something', keys: 'setup meta phone number connect signup',
    }
    const all = [...pages, accountAction, ...ACTIONS]
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return all
    return all.filter((it) => words.every((w) => `${it.label} ${it.keys}`.toLowerCase().includes(w)))
  }, [q, needsSetup])

  useEffect(() => {
    if (!open) return
    setQ(''); setI(0)
    const t = window.setTimeout(() => input.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])
  useEffect(() => { list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }) }, [i])

  if (!open) return null
  const go = (it?: Item) => { if (!it) return; onClose(); nav(it.to) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((v) => Math.min(items.length - 1, v + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((v) => Math.max(0, v - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[i]) }
    else if (e.key === 'Escape') onClose()
  }

  let last = ''
  return (
    <div className="anim-fade fixed inset-0 z-[55] flex items-start justify-center bg-black/45 p-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Search pages and actions" className="anim-sheet w-full max-w-xl overflow-hidden rounded-[24px] bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search size={20} className="shrink-0 text-ink-3" />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setI(0) }} onKeyDown={onKey}
            role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={items[i] ? `cmd-${i}` : undefined} aria-label="Search pages and actions"
            placeholder="Type a page or what you want to do…" className="h-16 w-full bg-transparent text-[18px] outline-none placeholder:text-ink-3" />
          <kbd className="shrink-0 rounded-md bg-mist px-2 py-1 text-[12px] font-semibold text-ink-2">Esc</kbd>
        </div>
        <ul ref={list} id="cmd-list" role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 && <li className="px-4 py-8 text-center text-ink-2">Nothing matches “{q}”. Try “broadcast”, “template” or “team”.</li>}
          {items.map((it, k) => {
            const head = it.group !== last ? it.group : null
            last = it.group
            return (
              <li key={it.label + it.to} role="presentation">
                {head && <div className="px-3 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-[.1em] text-ink-3">{head}</div>}
                <div id={`cmd-${k}`} data-i={k} role="option" aria-selected={k === i} onMouseMove={() => setI(k)} onClick={() => go(it)}
                  className={clsx('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] transition-colors duration-100', k === i ? 'bg-black text-white' : 'text-ink')}>
                  <span className="flex-1">{it.label}</span>
                  {k === i ? <CornerDownLeft size={16} className="text-lime" /> : <ArrowRight size={16} className="text-ink-3" />}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-line px-5 py-2.5 text-[13px] text-ink-3">
          <span><kbd className="font-semibold">↑ ↓</kbd> to move</span><span><kbd className="font-semibold">Enter</kbd> to open</span><span className="ml-auto">Ctrl K any time</span>
        </div>
      </div>
    </div>
  )
}
