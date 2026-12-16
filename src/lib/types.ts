// Row shapes mirror the Supabase tables in supabase/migrations (snake_case columns).

export type Stage = 'new' | 'contacted' | 'qualified' | 'won' | 'lost'
export type MsgStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'received'

export interface Base { id: string; org_id?: string; created_at: string }

export interface Contact extends Base {
  name: string
  phone: string
  email?: string | null
  tags: string[]
  stage: Stage
  source: string
  opted_in: boolean
  deal_value?: number | null
  notes?: string | null
  last_seen_at?: string | null
  attributes?: Record<string, string>
}

export interface Conversation extends Base {
  contact_id: string
  status: 'open' | 'pending' | 'resolved'
  assignee_id?: string | null
  unread_count: number
  last_message: string
  last_message_at: string
  window_expires_at?: string | null
  labels: string[]
  channel: 'whatsapp' | 'instagram'
  bot_active: boolean
  first_response_at?: string | null
}

export interface Message extends Base {
  conversation_id: string
  direction: 'in' | 'out'
  type: 'text' | 'template' | 'image' | 'document' | 'audio' | 'video' | 'interactive' | 'note' | 'system'
  body: string
  status: MsgStatus
  author?: string | null
  wa_message_id?: string | null
  meta?: Record<string, unknown>
}

export interface TemplateButton { type: 'quick_reply' | 'url' | 'phone' | 'copy_code'; text: string; value?: string }
export interface Template extends Base {
  name: string
  category: 'marketing' | 'utility' | 'authentication'
  language: string
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'paused'
  header_type: 'none' | 'text' | 'image' | 'video' | 'document'
  header_text?: string | null
  body: string
  footer?: string | null
  buttons: TemplateButton[]
  rejection_reason?: string | null
  updated_at: string
}

export interface CampaignStats { total: number; sent: number; delivered: number; read: number; replied: number; failed: number }
export interface Campaign extends Base {
  name: string
  template_id: string
  audience_type: 'tags' | 'all' | 'sheet' | 'csv'
  audience_tags: string[]
  sheet_url?: string | null
  variables: Record<string, string>
  status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'failed' | 'cancelled'
  scheduled_at?: string | null
  stats: CampaignStats
  est_cost: number
  retry_failed: boolean
}

export type FlowNodeType = 'trigger' | 'message' | 'buttons' | 'question' | 'condition' | 'action' | 'handoff' | 'ai' | 'form'
export interface FlowNodeConfig {
  save_to?: string
  action?: 'add_tag' | 'remove_tag' | 'set_stage' | 'set_attribute' | 'webhook'
  field?: 'tag' | 'stage' | 'attribute' | 'answer'
  op?: 'contains' | 'equals' | 'not_contains'
  key?: string
  value?: string
  assign_to?: string
  form_id?: string
}
export interface FlowNode { id: string; type: FlowNodeType; title: string; body: string; options?: string[]; next?: string[]; x: number; y: number; config?: FlowNodeConfig }
export interface Flow extends Base {
  name: string
  trigger_type: 'keyword' | 'any_message' | 'ad_click' | 'button' | 'new_contact'
  trigger_value: string
  active: boolean
  nodes: FlowNode[]
  runs: number
  completion_rate: number
  updated_at: string
}

export interface FormField { id: string; label: string; type: 'text' | 'phone' | 'email' | 'number' | 'select' | 'date' | 'textarea'; required: boolean; options?: string[] }
export interface WaForm extends Base {
  name: string
  description: string
  fields: FormField[]
  responses: number
  status: 'draft' | 'published'
  sync_to: string | null
  meta_flow_id?: string | null
  updated_at: string
}

export interface FormResponse extends Base { form_id: string; contact_id: string; answers: Record<string, string> }

export interface Product extends Base {
  name: string
  sku: string
  price: number
  compare_at?: number | null
  stock: number
  category: string
  active: boolean
  color: string
  description?: string
  image_url?: string | null
}

export interface OrderItem { product_id: string; name: string; qty: number; price: number }
export interface Order extends Base {
  contact_id: string
  items: OrderItem[]
  total: number
  status: 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled'
  payment_link?: string | null
  channel: 'whatsapp_catalog' | 'payment_link' | 'shopify' | 'woocommerce'
}

export interface Automation extends Base {
  name: string
  kind: 'welcome' | 'away' | 'keyword' | 'follow_up' | 'abandoned_cart' | 'sheet_row' | 'form_submitted' | 'tag_added' | 'order_update' | 'new_lead' | 'appointment_reminder' | 'appointment_update'
  active: boolean
  config: Record<string, any>
  runs: number
  description: string
}

export interface QuickReply extends Base { shortcut: string; text: string }

export interface TeamMember extends Base {
  user_id?: string | null
  name: string
  email: string
  role: 'owner' | 'admin' | 'agent'
  status: 'active' | 'invited'
  open_chats: number
}

export interface ApiKey extends Base { name: string; prefix: string; last_used_at?: string | null; scopes: string[] }
export interface WebhookEndpoint extends Base { url: string; events: string[]; active: boolean; last_status?: number | null; last_error?: string | null; secret?: string }

export interface Integration extends Base {
  key: string
  name: string
  category: 'ecommerce' | 'crm' | 'automation' | 'marketplace' | 'payments' | 'productivity' | 'ads'
  connected: boolean
  description: string
  settings?: Record<string, any>
}

export interface WaAccount extends Base {
  display_name: string
  phone: string
  waba_id: string
  phone_number_id: string
  quality: 'green' | 'yellow' | 'red'
  messaging_tier: string
  verified_name_status: 'approved' | 'pending' | 'none'
  status: 'connected' | 'pending' | 'disconnected'
  coexistence: boolean
}

export interface Organization {
  id: string
  name: string
  plan: 'trial' | 'starter' | 'growth' | 'pro' | 'enterprise'
  trial_ends_at: string | null
  seats: number
  business_hours: { start: string; end: string; days: number[]; timezone: string }
  settings: { away_message?: string; ai_enabled?: boolean; ai_instructions?: string; round_robin?: boolean
    ai_actions?: boolean
    booking?: Record<string, any>
    digest?: { enabled?: boolean; phone?: string; hour?: number } }
  paid_until?: string | null
}

export interface KnowledgeArticle extends Base { title: string; body: string }

export interface Analytics {
  first_reply_minutes: number | null
  resolved: number
  open: number
  broadcast: { sent: number; read: number; replied: number }
  revenue: number
  revenue_by_week: { week: string; orders: number; links: number }[]
  messages_by_day: { day: string; sent: number; read: number }[]
  team: { name: string; open: number; resolved: number; first_reply_minutes: number | null }[]
  sources: { source: string; count: number }[]
  fees: Record<string, number>
}

export interface Appointment extends Base {
  contact_id: string | null
  conversation_id: string | null
  service: string
  starts_at: string
  ends_at: string
  status: 'requested' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
  notes: string
  source: 'team' | 'ai' | 'api'
}
export interface Followup extends Base {
  contact_id: string
  conversation_id: string | null
  due_at: string
  message: string
  note: string
  status: 'pending' | 'sent' | 'due' | 'done' | 'cancelled' | 'failed'
  source: 'team' | 'ai'
  created_by: string
  last_error?: string | null
  sent_at?: string | null
}
export interface Digest extends Base {
  day: string
  summary: Record<string, number>
  text: string
  sent: boolean
  error?: string | null
}

export interface TableMap {
  contacts: Contact
  conversations: Conversation
  messages: Message
  templates: Template
  campaigns: Campaign
  flows: Flow
  forms: WaForm
  form_responses: FormResponse
  products: Product
  orders: Order
  automations: Automation
  quick_replies: QuickReply
  team_members: TeamMember
  api_keys: ApiKey
  webhook_endpoints: WebhookEndpoint
  integrations: Integration
  wa_accounts: WaAccount
  knowledge_articles: KnowledgeArticle
  appointments: Appointment
  followups: Followup
  digests: Digest
}
export type TableName = keyof TableMap
