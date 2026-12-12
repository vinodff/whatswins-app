import clsx from 'clsx'
import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { MsgStatus } from '../../lib/types'
import { initials } from '../../lib/format'

type Variant = 'primary' | 'dark' | 'ghost' | 'outline' | 'danger' | 'light'
export function Button({ variant = 'primary', size = 'md', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-50 whitespace-nowrap',
        size === 'sm' && 'h-9 px-3.5 text-sm',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-13 px-7 text-base',
        variant === 'primary' && 'bg-leaf text-white hover:bg-leaf-2',
        variant === 'dark' && 'bg-forest text-white hover:bg-forest-2',
        variant === 'light' && 'bg-white text-forest hover:bg-bubble',
        variant === 'ghost' && 'text-ink-2 hover:bg-mist',
        variant === 'outline' && 'border border-line bg-white text-ink hover:border-ink-3',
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
    <span className={clsx('inline-flex items-center gap-2 font-extrabold text-[20px] tracking-tight', light ? 'text-white' : 'text-forest', className)}>
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill={light ? '#d9fdd3' : '#0f3d2e'} />
        <path d="M14 34l8 8 14-16" fill="none" stroke={light ? '#0f3d2e' : '#d9fdd3'} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 42l20-22" fill="none" stroke="#2e86e8" strokeWidth="6" strokeLinecap="round" />
      </svg>
      WhatsWins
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
      className={clsx('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-leaf' : 'bg-[#cdd6d1]')}
    >
      <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
    </button>
  )
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={clsx('inline-flex flex-wrap gap-1 rounded-full bg-mist p-1', className)}>
      {items.map((it) => (
        <button
          key={it.value} role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={clsx('rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors', value === it.value ? 'bg-white text-ink shadow-sm' : 'text-ink-2 hover:text-ink')}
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={clsx('anim-rise flex max-h-[90vh] w-full flex-col rounded-2xl bg-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-ink-3 hover:bg-mist" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-full bg-bubble text-forest">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="max-w-sm text-ink-2">{body}</p>
      {action}
    </div>
  )
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-extrabold">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-ink-2">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx('rounded-2xl border border-line bg-white', className)}>{children}</section>
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'up' | 'down' }) {
  return (
    <div className="px-5 py-4">
      <div className="text-sm text-ink-3">{label}</div>
      <div className="mt-1 text-[26px] font-extrabold tabular-nums leading-tight">{value}</div>
      {hint && <div className={clsx('mt-0.5 text-sm', tone === 'up' ? 'text-leaf' : tone === 'down' ? 'text-rose' : 'text-ink-3')}>{hint}</div>}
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
          <div key={t.id} className={clsx('anim-rise rounded-full px-4 py-2.5 text-sm font-medium text-white shadow-lg', t.tone === 'ok' ? 'bg-forest' : 'bg-rose')}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastCtx)
