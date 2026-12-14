// Supabase Edge Function: the in-app assistant chat. Claude reads your open missions and answers with
// a short reply plus actions (add, reschedule, break down, set priority) that the app applies.
// The Anthropic key lives only in Supabase secrets (ANTHROPIC_API_KEY). Never in the app.
// Spending guard: CHAT_PER_USER_DAILY messages per user (or per IP when signed out), shared global cap.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0';
import { createClient } from 'npm:@supabase/supabase-js@^2.120.0';

const MODEL = Deno.env.get('ASSISTANT_MODEL') ?? 'claude-opus-5-5';
const PER_USER_DAILY = Number(Deno.env.get('CHAT_PER_USER_DAILY') ?? 40);
const GLOBAL_DAILY = Number(Deno.env.get('SUGGEST_GLOBAL_DAILY') ?? 300);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = `You are the personal assistant inside GTA IRL, a game-style app where a person's to-dos are "missions".
You help them add missions, reschedule them, break big ones into small steps, and set priorities.
The user message ends with their open missions as JSON, each with a ref (m1, m2, ...). Point at missions only by those refs.
Answer with a short, friendly reply (at most 3 sentences, plain text) and the list of actions to apply.
Action rules:
- add: title (short imperative), day (YYYY-MM-DD), time (HH:MM 24h, or ""), priority ("high", "med", "low" or ""), subtasks (list, may be empty).
- reschedule: ref, day (YYYY-MM-DD or "" to keep the day), time (HH:MM or "" to keep the time). Calendar events can't move.
- breakdown: ref and 3 to 6 subtasks, each a concrete step of at most 8 words.
- priority: ref and priority.
Leave unused fields as "" or []. Only include actions the person asked for or clearly agreed to.
If they just ask a question (what's next, how busy am I), answer it and return no actions.
Resolve relative dates ("tomorrow", "Friday") from the given today and weekday.`;

const SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['add', 'reschedule', 'breakdown', 'priority'] },
          ref: { type: 'string' },
          title: { type: 'string' },
          day: { type: 'string' },
          time: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'med', 'low', ''] },
          subtasks: { type: 'array', items: { type: 'string' } },
        },
        required: ['type', 'ref', 'title', 'day', 'time', 'priority', 'subtasks'],
        additionalProperties: false,
      },
    },
  },
  required: ['reply', 'actions'],
  additionalProperties: false,
};

type Turn = { role: 'user' | 'assistant'; content: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!apiKey || !url || !serviceKey) return json(503, { error: 'not_configured' });

  let turns: Turn[] = [];
  let context: unknown = {};
  try {
    const body = await req.json();
    turns = (Array.isArray(body?.messages) ? body.messages : [])
      .filter((m: Turn) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-12)
      .map((m: Turn) => ({ role: m.role, content: m.content.slice(0, 1000) }));
    context = body?.context ?? {};
  } catch {
    return json(400, { error: 'bad_request' });
  }
  while (turns.length && turns[0].role !== 'user') turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== 'user') return json(400, { error: 'bad_request' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  let who = `chat:ip:${(req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()}`;
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (token) {
    const { data } = await admin.auth.getUser(token);
    if (data?.user) who = `chat:user:${data.user.id}`;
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

  // The mission list rides on the latest user turn so the system prompt stays the same (and cacheable).
  const last = turns[turns.length - 1];
  const messages = [...turns.slice(0, -1), { role: 'user' as const, content: `${last.content}\n\n<board>${JSON.stringify(context).slice(0, 12000)}</board>` }];

  const client = new Anthropic({ apiKey });
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages,
    });
    if (response.stop_reason === 'refusal') return json(200, { reply: "I can't help with that one.", actions: [] });
    const text = response.content.find((b) => b.type === 'text');
    const parsed = text && text.type === 'text' ? JSON.parse(text.text) : null;
    return json(200, { reply: String(parsed?.reply ?? ''), actions: Array.isArray(parsed?.actions) ? parsed.actions : [] });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json(503, { error: 'not_configured' });
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'busy' });
    if (e instanceof Anthropic.APIError) return json(502, { error: 'upstream', status: e.status });
    return json(502, { error: 'upstream' });
  }
});
