import clsx from 'clsx'
import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { MsgStatus } from '../../lib/types'
import { initials } from '../../lib/format'
import { GuidePanel, GuideToggle } from '../app/Guide'

type Variant = 'primary' | 'lime' | 'dark' | 'ghost' | 'outline' | 'danger' | 'light'
export function Button({ variant = 'primary', size = 'md', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,border-color,transform] duration-200 active:scale-[.97] disabled:opacity-50 disabled:active:scale-100',
        size === 'sm' && 'h-9 px-3.5 text-sm',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-13 px-7 text-base',
        variant === 'primary' && 'bg-black text-white hover:bg-leaf-2',
        variant === 'lime' && 'bg-lime text-black hover:bg-[#a6dc00]',
        variant === 'dark' && 'bg-black text-white hover:bg-forest-2',
        variant === 'light' && 'bg-white text-black hover:bg-lime',
        variant === 'ghost' && 'text-ink-2 hover:bg-mist hover:text-ink',
        variant === 'outline' && 'border border-[#cfcfc7] bg-white text-ink hover:border-black',
        variant === 'danger' && 'bg-rose text-white hover:opacity-90',
        className,
      )}
    />
  )
}

const badgeTones = {
  green: 'bg-bubble text-forest',
  blue: 'bg-tick-soft text-[#1d5fae]',
  amber: 'bg-[#fdf1d6] text-[#8a5a00]',
  red: 'bg-[#fde4e4] text-[#a32020]',
  grey: 'bg-mist text-ink-2',
  dark: 'bg-forest text-white',
}
export function Badge({ tone = 'grey', children, className }: { tone?: keyof typeof badgeTones; children: ReactNode; className?: string }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', badgeTones[tone], className)}>{children}</span>
}

export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 text-[21px] font-[820] uppercase tracking-[.01em] [font-stretch:72%]', light ? 'text-white' : 'text-black', className)}>
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill={light ? '#b8f000' : '#000'} />
        <path d="M14 34l8 8 14-16" fill="none" stroke={light ? '#000' : '#b8f000'} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 42l20-22" fill="none" stroke={light ? '#000' : '#fff'} strokeWidth="6.5" strokeLinecap="round" />
      </svg>
      ConvoWins
    </span>
  )
}

/** Message status ticks: one grey (sent), two grey (delivered), two blue (read). */
export function Ticks({ status, className }: { status: MsgStatus; className?: string }) {
  if (status === 'received') return null
  if (status === 'failed') return <span className={clsx('text-rose text-xs font-semibold', className)}>Failed</span>
  if (status === 'queued') return <svg className={className} width="14" height="14" viewBox="0 0 16 16" aria-label="Queued"><circle cx="8" cy="8" r="6" fill="none" stroke="#8a968f" strokeWidth="1.6" /><path d="M8 5v3.4l2 1.2" stroke="#8a968f" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
  const color = status === 'read' ? '#2e86e8' : '#8a968f'
  return (
    <svg className={className} width="18" height="12" viewBox="0 0 18 12" aria-label={status}>
      <path d="M1 6.5l3.2 3.2L11 2.5" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {status !== 'sent' && <path d="M7 9.2l.6.5L14.4 2.5" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

const avatarColors = ['#188450', '#2773c7', '#b4572e', '#7a4cc2', '#c2185b', '#0f7c86', '#8a6a00']
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const c = avatarColors[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % avatarColors.length]
  return (
    <span className="inline-grid place-items-center rounded-full font-semibold text-white shrink-0" style={{ width: size, height: size, background: c, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={() => onChange(!checked)}
      className={clsx('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-300', checked ? 'bg-black' : 'bg-[#bdbdb5]')}
    >
      <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full shadow transition-[transform,background-color] duration-300 [transition-timing-function:cubic-bezier(.3,1.4,.5,1)]', checked ? 'translate-x-5.5 bg-lime' : 'translate-x-0.5 bg-white')} />
    </button>
  )
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={clsx('inline-flex flex-wrap gap-1 rounded-full bg-[#e6e6df] p-1', className)}>
      {items.map((it) => (
        <button
          key={it.value} role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={clsx('rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200', value === it.value ? 'bg-black text-white' : 'text-ink-2 hover:bg-white hover:text-ink')}
        >{it.label}</button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    ref.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="anim-fade fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={clsx('anim-sheet flex max-h-[90vh] w-full flex-col rounded-[26px] bg-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
          <h2 className="text-[26px] font-[820] uppercase leading-none [font-stretch:66%]">{title}</h2>
          <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mist text-ink-2 transition-colors hover:bg-black hover:text-white" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-6 py-3">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="anim-rise grid place-items-center gap-3 rounded-[24px] border-2 border-dashed border-[#d6d6ce] bg-white/60 px-6 py-14 text-center">
      <div className="anim-float grid h-16 w-16 place-items-center rounded-full bg-lime text-black">{icon}</div>
      <h3 className="mt-1 text-[28px] font-[820] uppercase leading-none [font-stretch:66%]">{title}</h3>
      <p className="max-w-sm text-ink-2">{body}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

/** Page title in the big narrow style, the page's purpose in one line, its main actions,
 *  and (when the page has one) the "How this page works" guide underneath. */
export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="anim-rise">
          <h1 className="text-[clamp(38px,4.4vw,58px)] font-[820] uppercase leading-[.88] [font-stretch:62%] [word-spacing:.05em]">{title}</h1>
          {sub && <p className="mt-3 max-w-2xl text-[17px] text-ink-2">{sub}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GuideToggle />
          {actions}
        </div>
      </div>
      <GuidePanel />
    </div>
  )
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx('rounded-[22px] border border-[#e6e6df] bg-white', className)}>{children}</section>
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'up' | 'down' }) {
  return (
    <div className="px-5 py-4">
      <div className="text-sm font-medium text-ink-3">{label}</div>
      <div className="mt-1.5 text-[40px] font-[820] leading-[.9] tabular-nums [font-stretch:64%]">{value}</div>
      {hint && <div className={clsx('mt-1.5 text-sm', tone === 'up' ? 'font-semibold text-black' : tone === 'down' ? 'text-rose' : 'text-ink-3')}>{hint}</div>}
    </div>
  )
}

// ---------- toasts ----------
type Toast = { id: number; text: string; tone: 'ok' | 'error' }
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s, { id, text, tone }])
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 3600)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={clsx('anim-sheet flex items-center gap-2 rounded-full py-2.5 pl-2.5 pr-4 text-sm font-medium text-white shadow-lg', t.tone === 'ok' ? 'bg-black' : 'bg-rose')}>
            <span className={clsx('grid h-6 w-6 place-items-center rounded-full text-[13px] font-bold', t.tone === 'ok' ? 'bg-lime text-black' : 'bg-white text-rose')}>{t.tone === 'ok' ? '✓' : '!'}</span>{t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastCtx)
