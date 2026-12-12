// Fast unit tests for the pure logic the server depends on. Run: deno test --no-lock -A tests/unit
import { bookingSettings, dayBounds, daySlots, humanTime, localDay, tzOffsetMinutes } from '../../supabase/functions/_shared/slots.ts'
import { csvUrl, normPhone, parseCsv } from '../../supabase/functions/_shared/sheets.ts'
import { fill, hmacHex, inBusinessHours, safeEqual, templateComponents, waId } from '../../supabase/functions/_shared/meta.ts'
import { AiError, cleanTurns, parseJson } from '../../supabase/functions/_shared/ai.ts'

function eq(actual: unknown, expected: unknown, msg = '') {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a !== e) throw new Error(`${msg}\n  expected ${e}\n  got      ${a}`)
}
function throws(fn: () => unknown, type: new (...a: any[]) => Error) {
  try { fn() } catch (e) { if (e instanceof type) return; throw new Error(`threw the wrong error: ${e}`) }
  throw new Error('did not throw')
}

// ---------------------------------------------------------------- booking slots
const IST = { enabled: true, days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '13:00', slot_minutes: 60, min_notice_hours: 0, timezone: 'Asia/Kolkata', max_days_ahead: 3650 }
const PAST = Date.UTC(2020, 0, 1) // "now" long before the test dates, so notice rules don't interfere

Deno.test('slots: time-zone offsets, including daylight saving', () => {
  eq(tzOffsetMinutes('Asia/Kolkata', 2026, 12, 14), 330)
  eq(tzOffsetMinutes('America/New_York', 2026, 1, 15), -300)
  eq(tzOffsetMinutes('America/New_York', 2026, 7, 15), -240)
  eq(tzOffsetMinutes('UTC', 2026, 7, 15), 0)
})

Deno.test('slots: a local day starts at local midnight', () => {
  const { from, to } = dayBounds('Asia/Kolkata', '2026-12-14')
  eq(new Date(from).toISOString(), '2026-12-13T18:30:00.000Z')
  eq(to - from, 864e5)
  eq(localDay('Asia/Kolkata', new Date('2026-12-12T19:00:00Z')), '2026-12-13', 'half past midnight in India is already the next day')
})

Deno.test('slots: open hours become slots in local time', () => {
  const r = daySlots(IST, '2026-12-14', new Set(), PAST) // a Monday
  eq(r.slots.map((s) => s.label), ['10:00', '11:00', '12:00'])
  eq(r.slots[0].starts_at, '2026-12-14T04:30:00.000Z')
  eq(r.slots[0].ends_at, '2026-12-14T05:30:00.000Z')
})

Deno.test('slots: shorter appointments give more slots and the last one ends by closing time', () => {
  eq(daySlots({ ...IST, slot_minutes: 45 }, '2026-12-14', new Set(), PAST).slots.map((s) => s.label), ['10:00', '10:45', '11:30', '12:15'])
})

Deno.test('slots: closed days, booked times, notice and range', () => {
  const sunday = daySlots(IST, '2026-12-13', new Set(), PAST)
  eq(sunday.slots.length, 0); eq(/Closed/.test(sunday.note), true)
  const booked = new Set([Date.parse('2026-12-14T05:30:00.000Z')])
  eq(daySlots(IST, '2026-12-14', booked, PAST).slots.map((s) => s.label), ['10:00', '12:00'], 'the booked 11:00 slot disappears')
  const now = Date.parse('2026-12-14T05:00:00.000Z') // 10:30 in India
  eq(daySlots({ ...IST, min_notice_hours: 1 }, '2026-12-14', new Set(), now).slots.map((s) => s.label), ['12:00'], 'needs an hour of notice')
  eq(daySlots({ ...IST, max_days_ahead: 7 }, '2027-03-01', new Set(), now).slots.length, 0, 'too far ahead')
  eq(daySlots(IST, '14-12-2026', new Set(), PAST).slots.length, 0, 'bad date format')
})

Deno.test('slots: defaults are safe when settings are missing', () => {
  const s = bookingSettings(undefined)
  eq([s.enabled, s.timezone, s.slot_minutes, s.days.includes(0)], [false, 'Asia/Kolkata', 60, false])
  eq(bookingSettings('nonsense').start, '10:00')
})

Deno.test('slots: human date and time read naturally', () => {
  const t = humanTime('Asia/Kolkata', '2026-12-14T04:30:00.000Z')
  eq(t.time, '10:00 am'); eq(/14 Dec/.test(t.date) && /Mon/.test(t.date), true)
})

// ---------------------------------------------------------------- phone numbers and sheets
Deno.test('phone numbers: Indian and international formats', () => {
  eq(normPhone('98765 43210'), '+919876543210')
  eq(normPhone('098765-43210'), '+919876543210')
  eq(normPhone('+1 (415) 555-0100'), '+14155550100')
  eq(normPhone('919876543210'), '+919876543210')
  eq(normPhone(''), '')
  eq(normPhone('call me'), '')
  eq(waId('+91 98765 43210'), '919876543210')
})

Deno.test('CSV: quotes, commas, line endings and blank rows', () => {
  const rows = parseCsv('Name,Phone,City\r\n"Rao, Ravi",98765 43210,"Vijay""wada"\r\n\r\nMeena,9000011111,Kakinada\n')
  eq(rows, [{ name: 'Rao, Ravi', phone: '98765 43210', city: 'Vijay"wada' }, { name: 'Meena', phone: '9000011111', city: 'Kakinada' }])
  eq(parseCsv(''), [])
  eq(parseCsv('Full Name,Phone No\nA,1').map(Object.keys)[0], ['full_name', 'phone_no'])
})

Deno.test('Google Sheet links become CSV export links', () => {
  eq(csvUrl('https://docs.google.com/spreadsheets/d/abc_123/edit#gid=42'), 'https://docs.google.com/spreadsheets/d/abc_123/export?format=csv&gid=42')
  eq(csvUrl('https://example.com/leads.csv'), 'https://example.com/leads.csv')
})

// ---------------------------------------------------------------- templates and variables
Deno.test('fill: named and nested variables, missing ones become empty', () => {
  eq(fill('Hi {{first_name}}, order {{ order.number }} {{missing}}!', { first_name: 'Ravi', order: { number: 7 } }), 'Hi Ravi, order 7 !')
})

Deno.test('template components: variables in order, blanks filled, URL and code buttons', () => {
  const c = templateComponents('Hi {{1}}, your code {{2}} expires {{3}}', { '2': '1234', '1': 'Ravi' }, [{ type: 'url', value: 'https://x.in/{{1}}' }, { type: 'copy_code' }])
  eq(c[0], { type: 'body', parameters: [{ type: 'text', text: 'Ravi' }, { type: 'text', text: '1234' }, { type: 'text', text: '-' }] })
  eq(c.slice(1).map((x: any) => x.sub_type), ['url', 'url'])
  eq(templateComponents('No variables', {}), [])
})

Deno.test('signatures: constant-time compare and HMAC', async () => {
  eq(safeEqual('abc', 'abc'), true); eq(safeEqual('abc', 'abd'), false); eq(safeEqual('abc', 'abcd'), false)
  eq(await hmacHex('key', 'The quick brown fox jumps over the lazy dog'), 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8')
})

Deno.test('business hours respect the time zone and days', () => {
  const h = { start: '10:00', end: '19:00', days: [1, 2, 3, 4, 5, 6], timezone: 'Asia/Kolkata' }
  eq(inBusinessHours(h, new Date('2026-12-14T05:00:00Z')), true, 'Monday 10:30 IST')
  eq(inBusinessHours(h, new Date('2026-12-14T14:00:00Z')), false, 'Monday 19:30 IST')
  eq(inBusinessHours(h, new Date('2026-12-13T05:00:00Z')), false, 'Sunday')
  eq(inBusinessHours(null), true, 'no hours set means always open')
})

// ---------------------------------------------------------------- AI helpers
Deno.test('AI turns: merged, start with the customer, end with the customer', () => {
  eq(cleanTurns([{ role: 'assistant', content: 'Welcome!' }, { role: 'user', content: 'hi' }, { role: 'user', content: 'price?' }, { role: 'assistant', content: ' ' }], 'fallback'),
    [{ role: 'user', content: 'hi\nprice?' }])
  eq(cleanTurns([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], 'next?'), [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'next?' }])
  eq(cleanTurns([], 'q'), [{ role: 'user', content: 'q' }])
})

Deno.test('AI JSON: fenced or chatty replies parse, garbage is a clear error', () => {
  eq(parseJson<{ a: number }>('```json\n{"a": 1}\n```').a, 1)
  eq(parseJson<{ a: number }>('Here you go: {"a": 2} hope it helps').a, 2)
  throws(() => parseJson('no json here'), AiError)
  throws(() => parseJson('{"a": }'), AiError)
})
