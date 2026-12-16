// Match the webhook's +<WhatsApp ID> key without guessing a country code or rewriting Instagram IDs.
export function contactPhone(raw: string): string {
  const value = raw.trim()
  const compact = value.replace(/[\s().-]/g, '')
  return /^\+?\d+$/.test(compact) ? '+' + compact.replace(/^\+/, '') : value
}
