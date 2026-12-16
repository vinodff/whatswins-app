import { useWhatsApp } from '../../lib/whatsapp'
import { Button, Panel } from '../ui'

export function ConnectionNotice() {
  const { error, refresh, loading } = useWhatsApp()
  return (
    <Panel className="p-6">
      {loading || !error ? <p role="status">Checking WhatsApp connection…</p> : (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p>Could not check your WhatsApp connection.</p>
          <Button variant="outline" onClick={refresh}>Try again</Button>
        </div>
      )}
    </Panel>
  )
}
