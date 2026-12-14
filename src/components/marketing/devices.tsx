// Device mockups and the story engine for the marketing site.
// A story is a timeline of beats: each beat holds for its duration and changes one thing on the screen.
// Stories play only while the device is on screen, loop with a short fade, and rest on the last beat
// (the business result) for people who ask their system for reduced motion.
import clsx from 'clsx'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from './motion'

function Signal() {
  return (
    <svg viewBox="0 0 54 14" aria-hidden="true" fill="currentColor">
      <rect x="0" y="9" width="3" height="5" rx="1" /><rect x="5" y="6" width="3" height="8" rx="1" /><rect x="10" y="3" width="3" height="11" rx="1" /><rect x="15" y="0" width="3" height="14" rx="1" />
      <path d="M27 4.6a10 10 0 0 1 12 0l-1.6 1.9a7.4 7.4 0 0 0-8.8 0zM29.9 8a5.6 5.6 0 0 1 6.2 0L33 11.8z" />
      <rect x="42.5" y="2" width="10" height="10" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".55" /><rect x="44" y="3.6" width="7" height="6.8" rx="1.3" />
    </svg>
  )
}

/** HTML/CSS phone: frame, side keys, island, status bar, glass shine. Children fill the screen. */
export function Phone({ children, time = '9:41', dark = false, buzz = false, fading = false, className, style }: {
  children: ReactNode; time?: string; dark?: boolean; buzz?: boolean; fading?: boolean; className?: string; style?: CSSProperties
}) {
  return (
    <div className={clsx('dv-phone-wrap', className)} style={style}>
      <div className="dv-phone" data-buzz={buzz}>
        <span className="dv-key l1" /><span className="dv-key l2" /><span className="dv-key l3" /><span className="dv-key r1" />
        <div className="dv-screen">
          <div className={clsx('dv-frame', fading && 'fade')}>{children}</div>
          <div className="dv-island" />
          <div className={clsx('dv-status', dark && 'dark')}><span>{time}</span><Signal /></div>
          <div className={clsx('dv-home-bar', dark && 'dark')} />
          <div className="dv-shine" />
        </div>
      </div>
    </div>
  )
}

/** On phones the laptop is shown close up: `pan` (0 to 1) moves the camera across the screen to where the
 *  action is, and `wide` pulls back to show the whole laptop for the result. Desktop ignores both. */
export function Laptop({ children, fading = false, className, pan = 0, wide = false }: { children: ReactNode; fading?: boolean; className?: string; pan?: number; wide?: boolean }) {
  return (
    <div className="dv-cam-frame">
    <div className={clsx('dv-laptop-wrap', className)} style={{ '--pan': pan, '--zoom': wide ? 1 : 1.62 } as CSSProperties}>
      <div className="dv-lid">
        <span className="dv-cam" />
        <div className="dv-lscreen">
          <div className={clsx('dv-frame', fading && 'fade')}>{children}</div>
          <div className="dv-shine" />
        </div>
      </div>
      <div className="dv-base" />
    </div>
    </div>
  )
}

/** Grows its row and fades in, so items above or below move smoothly. */
export function In({ on, up, children, className }: { on: boolean; up?: boolean; children: ReactNode; className?: string }) {
  return <div className={clsx('dv-in', up && 'up', on && 'on', className)}><div>{children}</div></div>
}

export function Pop({ on, children, className, style }: { on: boolean; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={clsx('dv-pop', on && 'on', className)} style={style}>{children}</div>
}

/** A finger tap: mounts when on, so the ring plays once per beat. Centred on its (positioned) parent. */
export function Tap({ on, small }: { on: boolean; small?: boolean }) {
  if (!on) return null
  return <span className={clsx('dv-tap', small && 'sm')} />
}

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  x: `${(i * 37 + 11) % 96}%`,
  dx: `${((i * 53) % 40) - 20}cqw`,
  r: `${((i * 97) % 720) - 360}deg`,
  d: `${(i % 7) * 70}ms`,
  t: `${1.6 + ((i * 13) % 9) / 10}s`,
  c: ['#b8f000', '#000000', '#ff5c8a', '#2e86e8', '#ffffff', '#ffc531'][i % 6],
}))

export function Confetti({ on }: { on: boolean }) {
  if (!on) return null
  return (
    <div className="dv-confetti" aria-hidden="true">
      {CONFETTI.map((p, i) => <i key={i} style={{ '--x': p.x, '--dx': p.dx, '--r': p.r, '--d': p.d, '--t': p.t, '--c': p.c } as CSSProperties} />)}
    </div>
  )
}

/** Types text with a blinking caret while `typing`; shows it whole once `done`. */
export function Typer({ text, typing, done, caret = true, speed = 42 }: { text: string; typing: boolean; done: boolean; caret?: boolean; speed?: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!typing) return
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(text.length, Math.floor((now - start) / speed))
      setN(k)
      if (k < text.length) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [typing, text, speed])
  const shown = done ? text : typing ? text.slice(0, n) : ''
  return <>{shown}{typing && !done && caret && <span className="dv-caret" />}</>
}

export function Dots() {
  return <span className="dv-dots" aria-hidden="true"><i /><i /><i /></span>
}

const inr = new Intl.NumberFormat('en-IN')

/** Counts up to `to` when on. */
export function CountUp({ to, on, prefix = '', suffix = '', duration = 1300, format = (n: number) => inr.format(n) }: {
  to: number; on: boolean; prefix?: string; suffix?: string; duration?: number; format?: (n: number) => string
}) {
  const [v, setV] = useState(0)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!on || reduced) return
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [on, to, duration, reduced])
  const shown = reduced ? to : on ? v : 0
  return <span className="tabular-nums">{prefix}{format(shown)}{suffix}</span>
}

/** App icons drawn for the mockups (not any real company's logo). */
export function ChatIcon({ bg = '#1aa35c' }: { bg?: string }) {
  return (
    <span className="dv-app" style={{ background: bg }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z" /></svg>
    </span>
  )
}
export function WinsIcon() {
  return (
    <span className="dv-app" style={{ background: '#000' }}>
      <svg viewBox="0 0 24 24" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 13l4 4 7-8" stroke="#b8f000" /><path d="M12 17l8-9" stroke="#fff" /></svg>
    </span>
  )
}
export function BagIcon() {
  return (
    <span className="dv-app" style={{ background: '#ff5c8a' }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>
    </span>
  )
}
export function CalIcon() {
  return (
    <span className="dv-app" style={{ background: '#2e6fd8' }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M4 10h16" /></svg>
    </span>
  )
}
export function SendIcon() {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20.5 21 12 3 3.5l1.8 7L15 12 4.8 13.5z" /></svg>
}
