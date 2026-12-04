// Read rows from a Google Sheet (shared as "Anyone with the link") or any CSV URL.
export function csvUrl(url: string) {
  const m = url.match(/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/)
  if (!m) return url
  const gid = url.match(/[#&?]gid=(\d+)/)?.[1]
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ''}`
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()))
  if (!head) return []
  const keys = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'))
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])))
}

export async function fetchSheet(url: string) {
  const res = await fetch(csvUrl(url), { redirect: 'follow' })
  if (!res.ok) throw new Error(`Could not read the sheet (${res.status}). Share it as "Anyone with the link can view".`)
  return parseCsv(await res.text())
}

/** Normalise an Indian or international number to +<digits>. */
export function normPhone(raw: string, defaultCc = '91') {
  const d = String(raw ?? '').replace(/\D/g, '')
  if (!d) return ''
  if (String(raw).trim().startsWith('+')) return '+' + d
  if (d.length === 10) return `+${defaultCc}${d}`
  if (d.length === 11 && d.startsWith('0')) return `+${defaultCc}${d.slice(1)}`
  return '+' + d
}
