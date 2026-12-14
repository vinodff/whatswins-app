// The app's menu: used by the sidebar and by Ctrl+K search.
import { CalendarDays, ChartColumn, Bot, ClipboardList, CodeXml, FileText, Inbox, LayoutDashboard, Megaphone, Plug, Settings, ShoppingBag, Users, Zap } from 'lucide-react'

export const groups: { label: string; items: { to: string; label: string; icon: typeof Inbox; end?: boolean }[] }[] = [
  { label: 'Workspace', items: [
    { to: '/app', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/app/inbox', label: 'Inbox', icon: Inbox },
    { to: '/app/contacts', label: 'Contacts', icon: Users },
  ] },
  { label: 'Marketing', items: [
    { to: '/app/broadcasts', label: 'Broadcasts', icon: Megaphone },
    { to: '/app/templates', label: 'Templates', icon: FileText },
  ] },
  { label: 'Automation', items: [
    { to: '/app/chatbots', label: 'Chatbots', icon: Bot },
    { to: '/app/automations', label: 'Auto follow-ups', icon: Zap },
    { to: '/app/forms', label: 'Forms', icon: ClipboardList },
  ] },
  { label: 'Sales', items: [
    { to: '/app/commerce', label: 'Catalog and orders', icon: ShoppingBag },
    { to: '/app/bookings', label: 'Bookings and follow-ups', icon: CalendarDays },
    { to: '/app/analytics', label: 'Analytics', icon: ChartColumn },
  ] },
  { label: 'Connect', items: [
    { to: '/app/integrations', label: 'Integrations', icon: Plug },
    { to: '/app/developers', label: 'API and webhooks', icon: CodeXml },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ] },
]

