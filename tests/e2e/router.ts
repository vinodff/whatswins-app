// Test-only: serves the ConvoWins Edge Function routes (function name: whatswins) on port 54322.
const target = Deno.env.get('ROUTES_MODULE') ?? new URL('../../supabase/functions/whatswins/routes.ts', import.meta.url).href
const { route } = await import(target)
Deno.serve({ port: 54322 }, async (req) => {
  const h = route(req)
  if (!h) return new Response('no route', { status: 404 })
  try { return await h(req) } catch (e) { console.error(e); return new Response(JSON.stringify({ error: String(e) }), { status: 500 }) }
})
