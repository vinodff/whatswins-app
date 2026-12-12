// Free appointment slots from the business's booking settings. Pure functions, shared by the AI agent and the API.

export interface BookingSettings {
  enabled?: boolean
  days?: number[] // 0 = Sunday … 6 = Saturday
  start?: string // "10:00", local time
  end?: string // "18:00", last slot ends by this time
  slot_minutes?: number
  min_notice_hours?: number
  max_days_ahead?: number
  timezone?: string
  auto_confirm?: boolean
  services?: string[]
}

export const BOOKING_DEFAULTS: Required<BookingSettings> = {
  enabled: false, days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '18:00', slot_minutes: 60,
  min_notice_hours: 2, max_days_ahead: 30, timezone: 'Asia/Kolkata', auto_confirm: false, services: [],
}

export const bookingSettings = (s: unknown): Required<BookingSettings> => ({ ...BOOKING_DEFAULTS, ...((s && typeof s === 'object' ? s : {}) as BookingSettings) })

/** Minutes the zone is ahead of UTC on the given day (handles zones with daylight saving). */
export function tzOffsetMinutes(tz: string, y: number, m: number, d: number): number {
  const probe = Date.UTC(y, m - 1, d, 12)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(probe)).map((x) => [x.type, x.value]))
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - probe) / 60000
}

/** The local calendar day of an instant, as YYYY-MM-DD. */
export function localDay(tz: string, at = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}`
}

/** UTC bounds of one local day. */
export function dayBounds(tz: string, date: string): { from: number; to: number } {
  const [y, m, d] = date.split('-').map(Number)
  const off = tzOffsetMinutes(tz, y, m, d)
  const from = Date.UTC(y, m - 1, d) - off * 60000
  return { from, to: from + 864e5 }
}

const toMin = (hhmm: string) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0) }

export interface Slot { starts_at: string; ends_at: string; label: string }

/** Open slots on a local date, minus booked start times (epoch ms). */
export function daySlots(raw: unknown, date: string, booked: Set<number>, now = Date.now()): { slots: Slot[]; note: string } {
  const s = bookingSettings(raw)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { slots: [], note: 'Date must look like YYYY-MM-DD.' }
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  if (!s.days.includes(dow)) return { slots: [], note: 'Closed on this day. Offer another day.' }
  const { from } = dayBounds(s.timezone, date)
  if (from > now + s.max_days_ahead * 864e5) return { slots: [], note: `Bookings open only ${s.max_days_ahead} days ahead.` }
  const step = Math.max(10, Number(s.slot_minutes) || 60)
  const earliest = now + Number(s.min_notice_hours || 0) * 36e5
  const slots: Slot[] = []
  for (let t = toMin(s.start); t + step <= toMin(s.end); t += step) {
    const at = from + t * 60000
    if (at < earliest || booked.has(at)) continue
    const hh = String(Math.floor(t / 60)).padStart(2, '0'), mm = String(t % 60).padStart(2, '0')
    slots.push({ starts_at: new Date(at).toISOString(), ends_at: new Date(at + step * 60000).toISOString(), label: `${hh}:${mm}` })
  }
  return { slots, note: slots.length ? 'Offer only these times.' : 'No free times that day. Offer another day.' }
}

/** Human date and time of an instant in a zone, e.g. "Sat, 13 Dec" and "11:00 am". */
export function humanTime(tz: string, iso: string): { date: string; time: string } {
  const at = new Date(iso)
  return {
    date: new Intl.DateTimeFormat('en-IN', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).format(at).replace(/\s+/g, ' '),
    time: new Intl.DateTimeFormat('en-IN', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(at).toLowerCase().replace(/\s+/g, ' '),
  }
}
