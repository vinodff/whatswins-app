// AI tools for the dashboard (OpenAI by default, Gemini or Anthropic as alternatives). Actions, as the signed-in user:
//   status                              which model is connected
//   test_agent    { question }          what the AI agent would answer (actions run in test mode: nothing is saved or sent)
//   suggest_reply { conversation_id }   a draft reply for the agent to edit and send
//   rewrite       { text, how }         polish, shorten, make friendlier or formal, or translate a draft
//   write_template { brief, category, language }   a template draft that follows Meta's rules
// The scheduler secret may call { action: 'health' } to check that the key works.
import { admin, asUser, callerOrg, cors, isSchedulerCall, json } from '../_shared/meta.ts'
import { AI_LIMIT, chatTurns, knowledgeText, takeAiQuota } from '../_shared/engine.ts'
import { agentReply } from '../_shared/agent.ts'
import { AiError, aiProvider, cleanTurns, llm, parseJson } from '../_shared/ai.ts'

const LANGS: Record<string, string> = { en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', mr: 'Marathi', bn: 'Bengali', ml: 'Malayalam', gu: 'Gujarati' }
const REWRITE: Record<string, string> = {
  polish: 'Fix spelling and grammar and make it clear. Keep the tone.',
  shorter: 'Make it shorter and easier to read on a phone.',
  friendlier: 'Make it warmer and friendlier, without being over the top.',
  formal: 'Make it polite and professional.',
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const body = await req.json().catch(() => ({}))
  const { provider, model } = aiProvider()

  if (body.action === 'health') {
    if (!(await isSchedulerCall(req))) return json({ error: 'Forbidden' }, 403)
    if (!provider) return json({ ok: false, provider, model, error: 'No AI key is set' })
    try {
      const reply = await llm('You are a health check. Reply with the single word OK.', [{ role: 'user', content: 'Are you working?' }], { maxTokens: 512 })
      return json({ ok: true, provider, model, reply: reply.slice(0, 40) })
    } catch (e) { return json({ ok: false, provider, model, error: e instanceof Error ? e.message : String(e) }) }
  }

  const me = await callerOrg(req)
  if (!me) return json({ error: 'Sign in first' }, 401)
  const db = admin()
  try {
    if (body.action === 'status') return json({ provider, model })

    const { data: org } = await db.from('organizations').select('*').eq('id', me.orgId).single()
    if (!org) return json({ error: 'Workspace not found' }, 404)

    if (body.action === 'test_agent') {
      const question = String(body.question ?? '').trim().slice(0, 1000)
      if (!question) return json({ error: 'Type a question first' }, 400)
      const ans = await agentReply(db, org, null, question)
      return json({ ...ans, provider, model })
    }

    if (!provider) throw new AiError('No AI key is set. Add OPENAI_API_KEY to your Supabase function secrets.')
    const spend = async () => { if (!(await takeAiQuota(db, me.orgId)).ok) throw new AiError(AI_LIMIT) }

    if (body.action === 'suggest_reply') {
      const { data: convo } = await asUser(req).from('conversations').select('id, contact_id').eq('id', body.conversation_id).maybeSingle()
      if (!convo) return json({ error: 'Conversation not found' }, 404)
      const { data: contact } = await db.from('contacts').select('name').eq('id', convo.contact_id).maybeSingle()
      const { kb } = await knowledgeText(db, me.orgId)
      const system = `You draft WhatsApp replies for ${me.name}, who works at ${org.name}. The customer is ${contact?.name ?? 'a customer'}.
${org.settings?.ai_instructions ?? ''}
Write the next message from the business to the customer. Plain text, no markdown, under 80 words, in the customer's language.
Use the knowledge below when it helps. Never invent prices, dates, stock or policies that are not in it; if a fact is missing, say the team will confirm it shortly.
Reply with the message only.

Knowledge:
${kb || '(none yet)'}`
      const turns = cleanTurns(await chatTurns(db, convo.id, 20), '(The customer has not replied yet. Write a short, friendly follow-up.)')
      await spend()
      return json({ text: await llm(system, turns, { maxTokens: 1024 }), provider, model })
    }

    if (body.action === 'rewrite') {
      const text = String(body.text ?? '').trim().slice(0, 4000)
      if (!text) return json({ error: 'Write something to rewrite first' }, 400)
      const how = String(body.how ?? 'polish')
      const lang = how.startsWith('translate:') ? LANGS[how.slice(10)] ?? how.slice(10) : null
      const instruction = lang ? `Translate it into ${lang}. Use simple, natural ${lang} that people use on WhatsApp.` : REWRITE[how] ?? REWRITE.polish
      const system = `You edit WhatsApp messages that ${org.name} sends to customers. ${instruction}
Keep the meaning and every fact, number, link, name and placeholder such as {{1}} exactly as written. Plain text, no markdown. Reply with the rewritten message only.`
      await spend()
      return json({ text: await llm(system, [{ role: 'user', content: text }], { maxTokens: 1500 }), provider, model })
    }

    if (body.action === 'write_template') {
      const brief = String(body.brief ?? '').trim().slice(0, 1000)
      if (!brief) return json({ error: 'Describe the message you want first' }, 400)
      const category = ['marketing', 'utility', 'authentication'].includes(body.category) ? body.category : 'marketing'
      const language = LANGS[body.language] ?? 'English'
      const system = `You write WhatsApp message templates for ${org.name} that Meta will approve. Category: ${category}. Write the body in ${language}.
Rules:
- Use numbered variables {{1}}, {{2}} ... in order, starting at {{1}}. {{1}} is usually the customer's first name.
- The body must not start or end with a variable, and must be under 900 characters. No markdown, at most two emojis.
- utility: about an order, booking, payment or account the customer already has. No offers or promotion.
- marketing: one clear offer or update. The footer must be "Reply STOP to opt out".
- authentication: the body is exactly "{{1}} is your verification code." translated into ${language}, and no footer.
Return JSON only: {"name": "lowercase_words_with_underscores", "body": "...", "footer": "... or empty"}`
      await spend()
      const raw = await llm(system, [{ role: 'user', content: brief }], { maxTokens: 2048, json: true })
      const t = parseJson<{ name?: string; body?: string; footer?: string }>(raw)
      let text = String(t.body ?? '').trim().slice(0, 1024)
      if (!text) throw new AiError('The AI did not return a message. Try describing it differently.')
      if (/\{\{\d+\}\}\s*$/.test(text)) text += '.'
      if (/^\s*\{\{\d+\}\}/.test(text) && category !== 'authentication') text = `Hi ${text}`
      const name = String(t.name ?? '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || `${category}_message`
      const footer = category === 'authentication' ? '' : category === 'marketing' && !/stop|opt.?out|unsubscribe/i.test(String(t.footer ?? '')) ? 'Reply STOP to opt out' : String(t.footer ?? '').slice(0, 60)
      return json({ name, body: text, footer, provider, model })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'AI request failed' }, e instanceof AiError ? 400 : 500)
  }
}
