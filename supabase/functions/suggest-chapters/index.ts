// Supabase Edge Function: suggest 3 to 5 story chapters for a goal with Claude Haiku 5.5.
// The Anthropic key lives only in Supabase secrets (ANTHROPIC_API_KEY). Never in the app.
// Spending guard: PER_USER_DAILY suggestions per user (or per IP when signed out), GLOBAL_DAILY in total.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0';
import { createClient } from 'npm:@supabase/supabase-js@^2.120.0';

const MODEL = 'claude-haiku-5-5';
const PER_USER_DAILY = Number(Deno.env.get('SUGGEST_PER_USER_DAILY') ?? 10);
const GLOBAL_DAILY = Number(Deno.env.get('SUGGEST_GLOBAL_DAILY') ?? 300);
const STATS = ['health', 'money', 'skills', 'reputation'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = `You help people turn a personal goal into a short storyline for a life-tracking game.
Split the goal into 3 to 5 chapters, in the order they should be done.
Each chapter is one concrete, doable step, written as a short imperative phrase of at most 8 words, with no numbering and no trailing period.
Make the first chapter something the person can start this week. Make the last chapter the point where the goal is reached.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!apiKey || !url || !serviceKey) return json(503, { error: 'not_configured' });

  let goal = '';
  let stat = '';
  try {
    const body = await req.json();
    goal = String(body?.goal ?? '').trim().slice(0, 200);
    stat = STATS.includes(body?.stat) ? body.stat : '';
  } catch {
    return json(400, { error: 'bad_request' });
  }
  if (goal.length < 3) return json(400, { error: 'goal_too_short' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Who is asking: the signed-in user if there is one, otherwise the caller's IP.
  let who = `ip:${(req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()}`;
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (token) {
    const { data } = await admin.auth.getUser(token);
    if (data?.user) who = `user:${data.user.id}`;
  }

  const day = new Date().toISOString().slice(0, 10);
  const { data: allowed, error: capError } = await admin.rpc('bump_ai_usage', {
    p_key: who,
    p_day: day,
    p_limit: PER_USER_DAILY,
    p_global_limit: GLOBAL_DAILY,
  });
  if (capError) return json(503, { error: 'not_configured' });
  if (!allowed) return json(429, { error: 'daily_limit', limit: PER_USER_DAILY });

  const client = new Anthropic({ apiKey });
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      system: SYSTEM,
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: { chapters: { type: 'array', items: { type: 'string' } } },
            required: ['chapters'],
            additionalProperties: false,
          },
        },
      },
      messages: [{ role: 'user', content: `Goal: ${goal}${stat ? `\nArea of life: ${stat}` : ''}` }],
    });
    if (response.stop_reason === 'refusal') return json(422, { error: 'refused' });
    const text = response.content.find((b) => b.type === 'text');
    const parsed = text && text.type === 'text' ? JSON.parse(text.text) : null;
    const chapters: string[] = (Array.isArray(parsed?.chapters) ? parsed.chapters : [])
      .map((c: unknown) => String(c).trim())
      .filter(Boolean)
      .slice(0, 5);
    if (chapters.length < 1) return json(502, { error: 'empty' });
    return json(200, { chapters });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json(503, { error: 'not_configured' });
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'busy' });
    if (e instanceof Anthropic.APIError) return json(502, { error: 'upstream', status: e.status });
    return json(502, { error: 'upstream' });
  }
});
