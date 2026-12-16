import { createContext, useContext } from 'react'
import type { UseTable } from './store'
import type { WaAccount } from './types'

export const WhatsAppContext = createContext<UseTable<'wa_accounts'> | null>(null)

// Match the default sender chosen by accountFor on the server.
export function primaryNumber(rows: WaAccount[]) {
  return rows.filter((row) => row.status === 'connected')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
}

export function useWhatsApp() {
  const state = useContext(WhatsAppContext)
  if (!state) throw new Error('WhatsApp status requires the workspace layout')
  return { ...state, primary: primaryNumber(state.rows) }
}
