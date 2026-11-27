import { z } from 'zod';

export const PROMPT_VERSION = 'coach-2026-11-27';

const citation = z.object({ table: z.string().min(1).max(40), id: z.string().uuid() });

export const insightSchema = z.object({
  title: z.string().min(3).max(160),
  detail: z.string().min(3).max(800),
  severity: z.enum(['positive', 'info', 'attention', 'risk']),
  citations: z.array(citation).max(8),
});

export const briefingSchema = z.object({
  summary: z.string().min(10).max(700),
  insights: z.array(insightSchema).min(1).max(8),
  reflection_questions: z.array(z.string().min(5).max(240)).max(4).default([]),
  data_gaps: z.array(z.string().max(240)).max(6).default([]),
});
export type BriefingOutput = z.infer<typeof briefingSchema>;

export const planChangeSchema = z.object({
  type: z.enum(['reduce_minutes', 'increase_minutes', 'pause_activity', 'add_activity']),
  activity_id: z.string().uuid().optional(),
  title: z.string().max(160).optional(),
  minutes: z.number().int().min(5).max(180).optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  competency_id: z.string().uuid().optional(),
  rationale: z.string().min(10).max(500),
  citations: z.array(citation).min(1).max(6),
}).superRefine((c, ctx) => {
  if (c.type !== 'add_activity' && !c.activity_id) ctx.addIssue({ code: 'custom', message: 'activity_id required' });
  if ((c.type === 'reduce_minutes' || c.type === 'increase_minutes' || c.type === 'add_activity') && !c.minutes) ctx.addIssue({ code: 'custom', message: 'minutes required' });
  if (c.type === 'add_activity' && (!c.title || !c.days?.length)) ctx.addIssue({ code: 'custom', message: 'title and days required' });
});

export const planAdjustmentSchema = z.object({
  summary: z.string().min(10).max(600),
  changes: z.array(planChangeSchema).max(5),
});
export type PlanAdjustmentOutput = z.infer<typeof planAdjustmentSchema>;

/** Extracts the first JSON object from model text (tolerates code fences). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object in model output');
  return JSON.parse(body.slice(start, end + 1));
}

/** Every citation must point at a record that was in the context the model saw. */
export function validateCitations(cites: { table: string; id: string }[], known: Map<string, { table: string; label: string }>): string[] {
  const errors: string[] = [];
  for (const c of cites) {
    const k = known.get(c.id);
    if (!k) errors.push(`Unknown record ${c.table}/${c.id}`);
    else if (k.table !== c.table) errors.push(`Record ${c.id} is a ${k.table}, not ${c.table}`);
  }
  return errors;
}
