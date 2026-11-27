import 'server-only';
import type { Snapshot } from '../data/snapshot';
import type { CitedRecord } from '../types';
import { buildContext } from './context';
import { AiUnavailableError, getProvider } from './provider';
import { briefingSchema, extractJson, planAdjustmentSchema, PROMPT_VERSION, validateCitations } from './schemas';

export type CoachKind = 'daily_briefing' | 'weekly_report' | 'plan_adjustment';

export type CoachOutcome =
  | { ok: true; id: string }
  | { ok: false; reason: 'disabled' | 'not_configured' | 'rate_limited' | 'budget' | 'unavailable' | 'invalid'; message: string };

const RULES = `You are the ASCEND development coach. Rules:
- Base every statement on the JSON context. Cite supporting records by their exact "id" and table.
- Never invent numbers, records, causes, or improvement. If data is insufficient, say so in data_gaps.
- Distinguish correlation from causation. A plateau or lack of change describes scores, not a cause.
- Do not make medical claims or prescribe training intensity for physical work.
- Prefer small, specific changes over more volume. Respect the user's daily time budget.
- Respond with a single JSON object only, matching the schema given.`;

const SCHEMAS: Record<CoachKind, string> = {
  daily_briefing: `{"summary": string (2-4 sentences), "insights": [{"title": string, "detail": string, "severity": "positive"|"info"|"attention"|"risk", "citations": [{"table": string, "id": uuid}]}] (1-6), "reflection_questions": string[] (0-3), "data_gaps": string[]}`,
  weekly_report: `{"summary": string (one paragraph covering execution, measured improvement, and bottlenecks), "insights": [{"title": string, "detail": string, "severity": "positive"|"info"|"attention"|"risk", "citations": [{"table": string, "id": uuid}]}] (2-8), "reflection_questions": string[] (2-4), "data_gaps": string[]}`,
  plan_adjustment: `{"summary": string, "changes": [{"type": "reduce_minutes"|"increase_minutes"|"pause_activity"|"add_activity", "activity_id"?: uuid (required unless add_activity), "title"?: string (add_activity), "minutes"?: int 5-180, "days"?: int[] 0=Sun..6=Sat (add_activity), "competency_id"?: uuid, "rationale": string, "citations": [{"table": string, "id": uuid}] (min 1)}] (0-5)}`,
};

const TASKS: Record<CoachKind, string> = {
  daily_briefing: 'Write today\'s performance briefing: what to focus on today and why.',
  weekly_report: 'Write the weekly development report for the last 7 days compared with the prior weeks available.',
  plan_adjustment: 'Propose at most 5 specific training plan changes that target measured gaps, plateaus, or time without change. Return zero changes if the data does not justify any.',
};

export async function runCoach(s: Snapshot, kind: CoachKind): Promise<CoachOutcome> {
  const { supabase, user, prefs } = s;
  if (!prefs.ai_enabled) return { ok: false, reason: 'disabled', message: 'AI coaching is off. Turn it on in Settings.' };
  const provider = getProvider(prefs.ai_provider);
  if (!provider) return { ok: false, reason: 'not_configured', message: 'No AI provider key is configured on the server.' };

  // Rate and budget limits.
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const monthStart = new Date(Date.UTC(dayStart.getUTCFullYear(), dayStart.getUTCMonth(), 1));
  const { count } = await supabase.from('ai_recommendations').select('id', { count: 'exact', head: true }).gte('created_at', dayStart.toISOString());
  if ((count ?? 0) >= prefs.ai_daily_request_limit) return { ok: false, reason: 'rate_limited', message: `Daily AI limit of ${prefs.ai_daily_request_limit} requests reached.` };
  const { data: usage } = await supabase.from('ai_recommendations').select('tokens_in, tokens_out').gte('created_at', monthStart.toISOString());
  const used = (usage ?? []).reduce((a: number, r: { tokens_in: number; tokens_out: number }) => a + r.tokens_in + r.tokens_out, 0);
  if (used >= prefs.ai_monthly_token_budget) return { ok: false, reason: 'budget', message: 'Monthly AI token budget reached. Adjust it in Settings.' };

  const { ctx, known, manifest } = buildContext(s);
  const base = { user_id: user.id, kind, provider: provider.name, model: provider.model, prompt_version: PROMPT_VERSION, input_manifest: manifest };
  const tone = { direct: 'Be concise and direct.', supportive: 'Be encouraging but honest.', analytical: 'Be analytical and precise.' }[prefs.ai_tone];

  let completion;
  try {
    completion = await provider.complete({
      system: `${RULES}\n${tone}\nOutput schema: ${SCHEMAS[kind]}`,
      user: `${TASKS[kind]}\n\nContext:\n${JSON.stringify(ctx)}`,
      maxTokens: kind === 'weekly_report' ? 1800 : 1200,
    });
  } catch (e) {
    const message = e instanceof AiUnavailableError ? e.message : 'AI request failed';
    await supabase.from('ai_recommendations').insert({ ...base, status: 'failed', error: message });
    return { ok: false, reason: 'unavailable', message: `${message}. Everything else keeps working; the rules-based briefing is still shown.` };
  }

  const tokens = { tokens_in: completion.tokensIn, tokens_out: completion.tokensOut };
  let parsed;
  try {
    const json = extractJson(completion.text);
    parsed = kind === 'plan_adjustment' ? planAdjustmentSchema.parse(json) : briefingSchema.parse(json);
  } catch (e) {
    await supabase.from('ai_recommendations').insert({ ...base, ...tokens, status: 'rejected_validation', error: `Output failed validation: ${(e as Error).message.slice(0, 400)}` });
    return { ok: false, reason: 'invalid', message: 'The AI response did not match the required format, so it was discarded.' };
  }

  const cites = 'insights' in parsed ? parsed.insights.flatMap((i) => i.citations) : parsed.changes.flatMap((c) => c.citations);
  const extraIds = 'changes' in parsed ? parsed.changes.flatMap((c) => [c.activity_id, c.competency_id].filter(Boolean) as string[]) : [];
  const errors = [...validateCitations(cites, known), ...extraIds.filter((id) => !known.has(id)).map((id) => `Unknown record ${id}`)];
  if (errors.length) {
    await supabase.from('ai_recommendations').insert({ ...base, ...tokens, output: parsed, status: 'rejected_validation', error: errors.slice(0, 5).join('; ') });
    return { ok: false, reason: 'invalid', message: 'The AI cited records that do not exist, so the response was discarded.' };
  }

  const cited: CitedRecord[] = [...new Map(cites.map((c) => [c.id, { table: c.table, id: c.id, label: known.get(c.id)!.label }])).values()];
  const requiresApproval = kind === 'plan_adjustment' && 'changes' in parsed && parsed.changes.length > 0;
  const { data, error } = await supabase.from('ai_recommendations')
    .insert({ ...base, ...tokens, output: parsed, cited_records: cited, status: 'proposed', requires_approval: requiresApproval })
    .select('id').single();
  if (error || !data) return { ok: false, reason: 'unavailable', message: 'Could not save the AI response.' };
  return { ok: true, id: data.id as string };
}
