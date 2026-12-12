// Language model calls for the AI agent and AI writing tools.
// Uses OpenAI when OPENAI_API_KEY is set (default model gpt-6-luna), otherwise Google Gemini (GEMINI_API_KEY),
// otherwise Anthropic (ANTHROPIC_API_KEY). AI_PROVIDER=openai|gemini|anthropic forces one.
// With no key, callers fall back to keyword matching over the knowledge base.

export interface Turn { role: 'user' | 'assistant'; content: string }
export interface LlmOptions { maxTokens?: number; json?: boolean }

export class AiError extends Error {}

const geminiKey = () => (Deno.env.get('GEMINI_API_KEY') || Deno.env.get('GOOGLE_API_KEY') || '').trim()
export const geminiModel = () => Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash'

const openaiKey = () => (Deno.env.get('OPENAI_API_KEY') || '').trim()
export const openaiModel = () => Deno.env.get('OPENAI_MODEL') || 'gpt-6-luna'
type Provider = 'openai' | 'gemini' | 'anthropic'
const NO_KEY = 'No AI key is set. Add OPENAI_API_KEY to your Supabase function secrets.'

export function aiProvider(): { provider: Provider | null; model: string | null } {
  const has: Record<Provider, boolean> = { openai: !!openaiKey(), gemini: !!geminiKey(), anthropic: !!Deno.env.get('ANTHROPIC_API_KEY') }
  const forced = (Deno.env.get('AI_PROVIDER') || '').toLowerCase() as Provider
  const order: Provider[] = forced && has[forced] ? [forced] : ['openai', 'gemini', 'anthropic']
  const p = order.find((x) => has[x])
  if (!p) return { provider: null, model: null }
  return { provider: p, model: p === 'openai' ? openaiModel() : p === 'gemini' ? geminiModel() : Deno.env.get('AI_MODEL') || 'claude-haiku-5-5' }
}

/** Merge same-role neighbours and make sure the conversation starts and ends with the customer. */
export function cleanTurns(turns: Turn[], fallback: string): Turn[] {
  const out: Turn[] = []
  for (const t of turns) {
    const content = String(t.content ?? '').trim()
    if (!content) continue
    if (out.length && out.at(-1)!.role === t.role) out.at(-1)!.content += `\n${content}`
    else out.push({ role: t.role, content })
  }
  while (out.length && out[0].role !== 'user') out.shift()
  if (!out.length || out.at(-1)!.role !== 'user') out.push({ role: 'user', content: fallback })
  return out
}

/** One model call. Returns the reply text, or throws AiError with a message fit for the dashboard. */
export async function llm(system: string, turns: Turn[], opts: LlmOptions = {}): Promise<string> {
  const { provider } = aiProvider()
  if (provider === 'openai') return openai(system, turns, opts)
  if (provider === 'gemini') return gemini(system, turns, opts)
  if (provider === 'anthropic') return anthropic(system, turns, opts)
  throw new AiError(NO_KEY)
}

async function openai(system: string, turns: Turn[], opts: LlmOptions): Promise<string> {
  const url = `${Deno.env.get('OPENAI_API_URL') || 'https://api.openai.com'}/v1/chat/completions`
  const body: Record<string, unknown> = {
    model: openaiModel(),
    messages: [{ role: 'developer', content: system }, ...turns.map((t) => ({ role: t.role, content: t.content }))],
    max_completion_tokens: opts.maxTokens ?? 1024,
    reasoning_effort: Deno.env.get('OPENAI_REASONING_EFFORT') || 'low',
  }
  if (opts.json) body.response_format = { type: 'json_object' }
  const post = () => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey()}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  })
  let res: Response
  try { res = await post() } catch (e) { throw new AiError(`Could not reach OpenAI: ${e instanceof Error ? e.message : e}`) }
  let out = await res.json().catch(() => ({}))
  // Older models reject some newer parameters; retry once with the basics.
  if (res.status === 400 && /reasoning|response_format|developer|max_completion_tokens/i.test(String(out?.error?.message ?? ''))) {
    delete body.reasoning_effort
    delete body.response_format
    ;(body.messages as { role: string }[])[0].role = 'system'
    res = await post()
    out = await res.json().catch(() => ({}))
  }
  if (!res.ok) throw new AiError(openaiError(res.status, String(out?.error?.message ?? ''), String(out?.error?.code ?? '')))
  const choice = out?.choices?.[0]
  const text = String(choice?.message?.content ?? '').trim()
  if (!text) throw new AiError(`OpenAI returned no text (${choice?.finish_reason ?? 'empty reply'}).`)
  return text
}

function openaiError(status: number, message: string, code: string): string {
  if (status === 401) return 'OpenAI rejected the API key. Check OPENAI_API_KEY in your Supabase function secrets.'
  if (code === 'insufficient_quota' || /quota|billing|credit/i.test(message)) return 'Your OpenAI account has no credit left. Add credit at platform.openai.com/settings/organization/billing.'
  if (status === 429) return 'OpenAI rate limit reached. Try again in a minute.'
  if (status === 404 || code === 'model_not_found') return `The OpenAI model "${openaiModel()}" is not available to your account. Set OPENAI_MODEL to a model you can use.`
  if (status === 403) return `OpenAI blocked the request: ${message.slice(0, 220)}`
  return `OpenAI error ${status}${message ? `: ${message.slice(0, 200)}` : ''}`
}

async function gemini(system: string, turns: Turn[], opts: LlmOptions): Promise<string> {
  const base = Deno.env.get('GEMINI_API_URL') || 'https://generativelanguage.googleapis.com'
  const url = `${base}/v1beta/models/${geminiModel()}:generateContent`
  const generationConfig: Record<string, unknown> = { maxOutputTokens: opts.maxTokens ?? 1024, thinkingConfig: { thinkingLevel: 'low' } }
  if (opts.json) generationConfig.responseMimeType = 'application/json'
  const payload = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
    generationConfig,
  }
  const post = (body: unknown) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  })
  let res: Response
  try { res = await post(payload) } catch (e) { throw new AiError(`Could not reach Gemini: ${e instanceof Error ? e.message : e}`) }
  let out = await res.json().catch(() => ({}))
  // Older models reject thinkingConfig; retry once without it.
  if (res.status === 400 && /thinking/i.test(String(out?.error?.message ?? ''))) {
    delete generationConfig.thinkingConfig
    res = await post(payload)
    out = await res.json().catch(() => ({}))
  }
  if (!res.ok) throw new AiError(geminiError(res.status, String(out?.error?.message ?? '')))
  const cand = out?.candidates?.[0]
  const text = ((cand?.content?.parts ?? []) as { text?: string; thought?: boolean }[])
    .filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('').trim()
  if (!text) {
    const why = out?.promptFeedback?.blockReason ?? cand?.finishReason ?? 'empty reply'
    throw new AiError(`Gemini returned no text (${why}).`)
  }
  return text
}

function geminiError(status: number, message: string): string {
  if (status === 400 && /api key|credential|ACCESS_TOKEN/i.test(message)) return 'Gemini rejected the API key. Check GEMINI_API_KEY in your Supabase function secrets.'
  if (status === 403 && /billing|balance|payment|project/i.test(message)) return `Google AI Studio blocked the request: ${message.slice(0, 220)}`
  if (status === 401 || status === 403) return 'Gemini rejected the API key. Check GEMINI_API_KEY in your Supabase function secrets.'
  if (status === 404) return `The Gemini model "${geminiModel()}" was not found. Set GEMINI_MODEL to a current model.`
  if (status === 429) return 'Gemini rate limit reached. Try again in a minute, or raise your Google AI Studio quota.'
  return `Gemini error ${status}${message ? `: ${message.slice(0, 200)}` : ''}`
}

async function anthropic(system: string, turns: Turn[], opts: LlmOptions): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${Deno.env.get('ANTHROPIC_API_URL') ?? 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST',
      headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: Deno.env.get('AI_MODEL') || 'claude-haiku-5-5', max_tokens: opts.maxTokens ?? 1024, system: opts.json ? `${system}\nReply with JSON only.` : system, messages: turns }),
      signal: AbortSignal.timeout(45000),
    })
  } catch (e) { throw new AiError(`Could not reach the AI service: ${e instanceof Error ? e.message : e}`) }
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new AiError(`AI error ${res.status}: ${String(out?.error?.message ?? '').slice(0, 200)}`)
  const text = String(out?.content?.[0]?.text ?? '').trim()
  if (!text) throw new AiError('The AI returned no text.')
  return text
}

/** Pull the first JSON object out of a model reply. */
export function parseJson<T>(text: string): T {
  const s = text.replace(/^```(?:json)?\s*|\s*```$/g, '')
  const start = s.indexOf('{'), end = s.lastIndexOf('}')
  if (start < 0 || end <= start) throw new AiError('The AI reply was not in the expected format. Try again.')
  try { return JSON.parse(s.slice(start, end + 1)) as T } catch { throw new AiError('The AI reply was not in the expected format. Try again.') }
}

// ---------------------------------------------------------------- tool calling (OpenAI)
export interface ToolDef { name: string; description: string; parameters: Record<string, unknown> }
export interface ToolCall { id: string; name: string; args: Record<string, unknown> }
export type ChatMessage = Record<string, unknown>

/** One OpenAI chat step that may ask for tools. Returns the text and any tool calls, plus the raw message to append. */
export async function openaiStep(messages: ChatMessage[], tools: ToolDef[], opts: LlmOptions = {}): Promise<{ text: string; calls: ToolCall[]; message: ChatMessage }> {
  const url = `${Deno.env.get('OPENAI_API_URL') || 'https://api.openai.com'}/v1/chat/completions`
  const body: Record<string, unknown> = {
    model: openaiModel(),
    messages,
    max_completion_tokens: opts.maxTokens ?? 1500,
    reasoning_effort: Deno.env.get('OPENAI_REASONING_EFFORT') || 'low',
  }
  if (tools.length) { body.tools = tools.map((t) => ({ type: 'function', function: t })); body.tool_choice = 'auto' }
  let res: Response
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey()}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) })
  } catch (e) {
    throw new AiError(`Could not reach OpenAI: ${e instanceof Error ? e.message : e}`)
  }
  const out = await res.json().catch(() => ({})) as Record<string, any>
  if (!res.ok) throw new AiError(openaiError(res.status, String(out?.error?.message ?? ''), String(out?.error?.code ?? '')))
  const msg = out?.choices?.[0]?.message ?? {}
  const calls: ToolCall[] = (msg.tool_calls ?? []).filter((c: Record<string, any>) => c?.type === 'function' || c?.function).map((c: Record<string, any>) => {
    let args: Record<string, unknown> = {}
    try { args = JSON.parse(c.function?.arguments || '{}') } catch { args = {} }
    return { id: String(c.id), name: String(c.function?.name ?? ''), args }
  })
  const message: ChatMessage = { role: 'assistant', content: msg.content ?? null }
  if (msg.tool_calls?.length) message.tool_calls = msg.tool_calls
  return { text: String(msg.content ?? '').trim(), calls, message }
}
