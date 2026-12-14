// Motion hooks for the marketing site: media queries, on-screen detection and the story timeline.
import { useCallback, useEffect, useRef, useState } from 'react'
import type React from 'react'

export function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setMatch(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)')

/** Observes an element; calls back with true when at least `threshold` of it is visible. */
export function useVisible<T extends Element>(onChange: (visible: boolean) => void, threshold = 0.45, once = false) {
  const ref = useRef<T>(null)
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { cb.current(true); return }
    const io = new IntersectionObserver(([e]) => {
      cb.current(e.isIntersecting)
      if (once && e.isIntersecting) io.disconnect()
    }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [threshold, once])
  return ref
}

const FADE_MS = 420

export interface StoryState {
  ref: React.RefObject<HTMLElement | null>
  beat: number
  cycle: number
  fading: boolean
  playing: boolean
  paused: boolean
  reduced: boolean
  durations: number[]
  /** Pause or resume (people can stop any moving story, WCAG 2.2.2). */
  toggle: () => void
  /** Jump to a beat and keep playing from there. */
  go: (beat: number) => void
}

/** Drives a story: a timeline of beats that plays while on screen and active, loops with a fade,
 *  and rests on the last beat (the result) for reduced motion until someone steps through it. */
export function useStory(durations: number[], active = true): StoryState {
  const reduced = useReducedMotion()
  const [visible, setVisible] = useState(false)
  const [beat, setBeat] = useState(0)
  const [cycle, setCycle] = useState(0)
  const [fading, setFading] = useState(false)
  const [paused, setPaused] = useState(false)
  const [manual, setManual] = useState<number | null>(null)
  const ref = useVisible<HTMLElement>(useCallback((v: boolean) => {
    setVisible(v)
    if (!v) { setBeat(0); setFading(false) } // start from the top next time it comes into view
  }, []), 0.4)
  const playing = visible && active && !reduced && !paused
  useEffect(() => {
    if (!playing) return
    if (fading) {
      const t = window.setTimeout(() => { setBeat(0); setCycle((c) => c + 1); setFading(false) }, FADE_MS)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => {
      if (beat + 1 >= durations.length) setFading(true)
      else setBeat(beat + 1)
    }, durations[beat])
    return () => window.clearTimeout(t)
  }, [playing, beat, fading, durations])
  const last = durations.length - 1
  return {
    ref, cycle, fading, playing, paused, reduced, durations,
    beat: reduced ? (manual ?? last) : beat,
    toggle: () => setPaused((p) => !p),
    go: (b: number) => { setFading(false); if (reduced) setManual(b); else setBeat(b) },
  }
}

/** Tilts an element toward the pointer with a soft spring. Desktop pointers only. */
export function useTilt<T extends HTMLElement>(max = 7) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0
    const tick = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08
      el.style.transform = `perspective(1100px) rotateY(${x}deg) rotateX(${y}deg)`
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.01 ? requestAnimationFrame(tick) : 0
    }
    const move = (e: PointerEvent) => {
      tx = ((e.clientX / window.innerWidth) - 0.5) * 2 * max
      ty = -((e.clientY / window.innerHeight) - 0.5) * 2 * max * 0.6
      if (!raf) raf = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [max])
  return ref
}

/** Pulls a button a few pixels toward the pointer while it is near. */
export function useMagnet<T extends HTMLElement>(strength = 0.22) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      el.style.translate = `${(e.clientX - (r.left + r.width / 2)) * strength}px ${(e.clientY - (r.top + r.height / 2)) * strength}px`
    }
    const leave = () => { el.style.translate = '0 0' }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [strength])
  return ref
}

/** Smoothly tweens a number toward a target (for prices that change with a toggle). */
export function useTween(target: number, ms = 520) {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now(), a = from.current
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms)
      const val = a + (target - a) * (1 - Math.pow(1 - p, 3))
      from.current = val
      setV(val)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}
