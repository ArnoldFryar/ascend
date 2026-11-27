'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { addDays, todayIn, weekStart } from '../dates';
import { loadSnapshot } from '../data/snapshot';
import { requireUser } from '../supabase/server';
import { dbError, formObject, parseForm, zDate, zUuid, type ActionState } from './form';

const refresh = () => { revalidatePath('/improvement'); revalidatePath('/'); };

const actionSchema = z.object({
  kind: z.enum(['corrective', 'preventive']),
  competency_id: zUuid.optional(), rca_id: zUuid.optional(),
  performance_gap: z.string().min(3).max(2000), observed_problem: z.string().max(2000).optional(),
  root_cause: z.string().max(2000).optional(), action: z.string().min(3).max(2000),
  responsible: z.string().max(120).default('Me'), due_date: zDate.optional(), verification_criteria: z.string().max(2000).optional(),
});

export async function createCorrectiveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(actionSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const d = p.data;
  const { error } = await supabase.from('corrective_actions').insert({
    ...d, user_id: user.id, competency_id: d.competency_id ?? null, rca_id: d.rca_id ?? null, observed_problem: d.observed_problem ?? null,
    root_cause: d.root_cause ?? null, due_date: d.due_date ?? null, verification_criteria: d.verification_criteria ?? null,
  });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Action added' };
}

const statusSchema = z.object({
  id: zUuid, status: z.enum(['open', 'in_progress', 'done', 'verified_effective', 'ineffective', 'cancelled']),
  effectiveness_review: z.string().max(2000).optional(),
}).refine((s) => !['verified_effective', 'ineffective'].includes(s.status) || !!s.effectiveness_review, { message: 'describe what the verification showed', path: ['effectiveness_review'] });

export async function updateCorrectiveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(statusSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase } = await requireUser();
  const { error } = await supabase.from('corrective_actions').update({
    status: p.data.status, effectiveness_review: p.data.effectiveness_review ?? null,
    reviewed_at: ['verified_effective', 'ineffective'].includes(p.data.status) ? new Date().toISOString() : null,
  }).eq('id', p.data.id);
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Updated' };
}

export async function createRca(_: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const p = parseForm(z.object({ problem: z.string().min(3).max(2000), competency_id: zUuid.optional(), root_cause: z.string().max(2000).optional() }), fd);
  if (!p.ok) return { error: p.error };
  const whys = [1, 2, 3, 4, 5].map((i) => ({ why: String(raw[`why_${i}`] ?? '').slice(0, 1000) })).filter((w) => w.why);
  if (!whys.length) return { error: 'Answer at least the first "why".' };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('root_cause_analyses').insert({ user_id: user.id, problem: p.data.problem, competency_id: p.data.competency_id ?? null, whys, root_cause: p.data.root_cause ?? null });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Analysis saved' };
}

export async function createPdca(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(z.object({ title: z.string().min(3).max(200), plan: z.string().max(4000).optional(), competency_id: zUuid.optional() }), fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('pdca_cycles').insert({ user_id: user.id, title: p.data.title, plan: p.data.plan ?? null, competency_id: p.data.competency_id ?? null });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Cycle started' };
}

export async function advancePdca(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(z.object({ id: zUuid, stage: z.enum(['plan', 'do', 'check', 'act']), notes: z.string().max(4000).optional() }), fd);
  if (!p.ok) return { error: p.error };
  const next = { plan: 'do', do: 'check', check: 'act', act: 'closed' }[p.data.stage];
  const field = { plan: 'plan', do: 'do_notes', check: 'check_notes', act: 'act_notes' }[p.data.stage];
  const { supabase } = await requireUser();
  const { error } = await supabase.from('pdca_cycles').update({ [field]: p.data.notes ?? null, stage: next }).eq('id', p.data.id);
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Saved' };
}

const reviewSchema = z.object({ kind: z.enum(['weekly', 'monthly', 'retrospective']), wins: z.string().max(4000).optional(), gaps: z.string().max(4000).optional(), lessons: z.string().max(4000).optional(), next_focus: z.string().max(4000).optional() });

/** Saves a review with a snapshot of the computed metrics at the time it was written. */
export async function saveReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(reviewSchema, fd);
  if (!p.ok) return { error: p.error };
  const s = await loadSnapshot();
  const today = todayIn(s.profile.timezone);
  const start = p.data.kind === 'monthly' ? `${today.slice(0, 8)}01` : weekStart(today, s.prefs.week_starts_on);
  const end = p.data.kind === 'monthly' ? today : addDays(start, 6);
  const mv = (m: { ok: boolean; value?: unknown }) => (m.ok ? m.value : null);
  const { error } = await s.supabase.from('weekly_reviews').upsert({
    user_id: s.user.id, period_start: start, period_end: end, ...p.data,
    metrics: { adherence_7d: mv(s.metrics.adherence7), adherence_28d: mv(s.metrics.adherence28), minutes_7d: mv(s.metrics.minutes7), gap: mv(s.metrics.gap), goals_on_track: mv(s.metrics.goalsOnTrack), benchmarks_30d: s.metrics.assessmentFrequency30 },
  }, { onConflict: 'user_id,kind,period_start' });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Review saved' };
}
