'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '../supabase/server';
import { computeScore } from '../scoring';
import type { Rubric, ScoringMethod } from '../types';
import { dbError, formObject, parseForm, zOptInt, zUuid, type ActionState } from './form';

const refresh = (id?: string) => { revalidatePath('/assessments'); if (id) revalidatePath(`/assessments/${id}`); revalidatePath('/'); revalidatePath('/analytics'); };

/** "Structure | 2 | 4" per line: criterion, weight (default 1), max points (default 4). */
function parseRubric(text: string | undefined) {
  return (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12).map((line, i) => {
    const [criterion, w, m] = line.split('|').map((s) => s.trim());
    return { criterion: criterion!.slice(0, 120), weight: Math.max(0.1, Number(w) || 1), max_points: Math.min(10, Math.max(1, Math.round(Number(m) || 4))), sort_order: i };
  });
}

const createSchema = z.object({
  name: z.string().min(1).max(160),
  kind: z.enum(['baseline', 'recurring', 'custom', 'timed', 'knowledge', 'practical', 'self', 'external', 'ai_assisted']),
  scoring_method: z.enum(['percent', 'points', 'rubric', 'raw_higher_better', 'raw_lower_better']),
  unit: z.string().max(40).optional(),
  competency_id: zUuid.optional(),
  area_id: zUuid.optional(),
  recurrence_days: zOptInt(1, 365),
  methodology: z.string().min(10, 'describe the method so future results are comparable').max(4000),
  instructions: z.string().max(4000).optional(),
  difficulty: z.coerce.number().int().min(1).max(5),
  time_limit_seconds: zOptInt(1, 86400),
  max_score: z.coerce.number().positive().optional(),
  rubric: z.string().max(4000).optional(),
}).superRefine((a, ctx) => {
  if (a.scoring_method === 'points' && !a.max_score) ctx.addIssue({ code: 'custom', path: ['max_score'], message: 'required for points scoring' });
  if (a.scoring_method === 'rubric' && parseRubric(a.rubric).length === 0) ctx.addIssue({ code: 'custom', path: ['rubric'], message: 'add at least one rubric criterion' });
});

export async function createAssessment(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(createSchema, fd);
  if (!p.ok) return { error: p.error };
  const d = p.data;
  const { supabase, user } = await requireUser();
  const { data: a, error } = await supabase.from('assessments').insert({
    user_id: user.id, name: d.name, kind: d.kind, scoring_method: d.scoring_method, unit: d.unit ?? null,
    competency_id: d.competency_id ?? null, area_id: d.area_id ?? null, recurrence_days: d.recurrence_days ?? null,
  }).select('id').single();
  if (error || !a) return { error: dbError(error) };
  const vErr = await insertVersion(supabase, user.id, a.id, 1, d);
  if (vErr) return { error: vErr };
  refresh();
  return { ok: 'Assessment created' };
}

type Db = Awaited<ReturnType<typeof requireUser>>['supabase'];
async function insertVersion(supabase: Db, uid: string, assessmentId: string, version: number, d: { methodology: string; instructions?: string; difficulty: number; time_limit_seconds?: number; max_score?: number; rubric?: string }) {
  const { data: v, error } = await supabase.from('assessment_versions').insert({
    user_id: uid, assessment_id: assessmentId, version, methodology: d.methodology, instructions: d.instructions ?? null,
    difficulty: d.difficulty, time_limit_seconds: d.time_limit_seconds ?? null, max_score: d.max_score ?? null,
  }).select('id').single();
  if (error || !v) return dbError(error);
  const rubric = parseRubric(d.rubric);
  if (rubric.length) {
    const { error: re } = await supabase.from('assessment_rubrics').insert(rubric.map((r) => ({ ...r, user_id: uid, version_id: v.id })));
    if (re) return dbError(re);
  }
  return null;
}

const versionSchema = z.object({
  assessment_id: zUuid,
  methodology: z.string().min(10).max(4000),
  instructions: z.string().max(4000).optional(),
  difficulty: z.coerce.number().int().min(1).max(5),
  time_limit_seconds: zOptInt(1, 86400),
  max_score: z.coerce.number().positive().optional(),
  rubric: z.string().max(4000).optional(),
});

export async function createVersion(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(versionSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { data: last } = await supabase.from('assessment_versions').select('version').eq('assessment_id', p.data.assessment_id).order('version', { ascending: false }).limit(1).single();
  const err = await insertVersion(supabase, user.id, p.data.assessment_id, (last?.version ?? 0) + 1, p.data);
  if (err) return { error: err };
  refresh(p.data.assessment_id);
  return { ok: `Version ${(last?.version ?? 0) + 1} created. Earlier results stay comparable only with their own version.` };
}

const resultSchema = z.object({
  assessment_id: zUuid,
  version_id: zUuid,
  purpose: z.enum(['benchmark', 'practice']),
  evaluator: z.enum(['self', 'external', 'ai', 'automated']),
  evaluator_name: z.string().max(120).optional(),
  testing_conditions: z.string().max(2000).optional(),
  raw_score: z.coerce.number().finite().optional(),
  duration_seconds: zOptInt(0, 86400),
  confidence: z.enum(['high', 'medium', 'low']),
  limitations: z.string().max(2000).optional(),
  feedback: z.string().max(4000).optional(),
  recommendations: z.string().max(4000).optional(),
  taken_at: z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/).optional(),
});

export async function recordResult(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(resultSchema, fd);
  if (!p.ok) return { error: p.error };
  const d = p.data;
  const { supabase, user } = await requireUser();
  const [{ data: a }, { data: v }, { data: rubric }] = await Promise.all([
    supabase.from('assessments').select('scoring_method').eq('id', d.assessment_id).single(),
    supabase.from('assessment_versions').select('max_score, assessment_id').eq('id', d.version_id).single(),
    supabase.from('assessment_rubrics').select('*').eq('version_id', d.version_id).order('sort_order'),
  ]);
  if (!a || !v || v.assessment_id !== d.assessment_id) return { error: 'Assessment version not found.' };
  const raw = formObject(fd);
  const points = new Map<string, number>();
  for (const r of (rubric ?? []) as Rubric[]) {
    const val = raw[`rubric_${r.id}`];
    if (val != null) {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 0 || n > r.max_points) return { error: `${r.criterion}: score 0 to ${r.max_points}.` };
      points.set(r.id, n);
    }
  }
  const s = computeScore(a.scoring_method as ScoringMethod, d.raw_score, v.max_score, (rubric ?? []) as Rubric[], points);
  if (s.error) return { error: s.error };

  // Self and AI evaluations can't claim high confidence (also enforced by a DB constraint).
  const capped = (d.evaluator === 'self' || d.evaluator === 'ai') && d.confidence === 'high';
  const confidence = capped ? 'medium' : d.confidence;
  const limitations = [d.limitations, capped ? 'Confidence capped at medium for a self or AI evaluation.' : null, d.evaluator === 'ai' ? 'AI-generated evaluation; may be wrong.' : null].filter(Boolean).join(' ');

  const { data: res, error } = await supabase.from('assessment_results').insert({
    user_id: user.id, assessment_id: d.assessment_id, version_id: d.version_id, purpose: d.purpose, evaluator: d.evaluator,
    evaluator_name: d.evaluator_name ?? null, testing_conditions: d.testing_conditions ?? null, raw_score: s.raw, score_pct: s.score,
    raw_results: Object.fromEntries([...points].map(([k, n]) => [k, n])), duration_seconds: d.duration_seconds ?? null,
    confidence, limitations: limitations || null, feedback: d.feedback ?? null, recommendations: d.recommendations ?? null,
    taken_at: d.taken_at ? new Date(d.taken_at.length === 10 ? `${d.taken_at}T12:00:00Z` : d.taken_at).toISOString() : new Date().toISOString(),
  }).select('id').single();
  if (error || !res) return { error: dbError(error) };
  if (points.size) {
    await supabase.from('assessment_rubric_scores').insert([...points].map(([rubric_id, pts]) => ({ user_id: user.id, result_id: res.id, rubric_id, points: pts })));
  }
  refresh(d.assessment_id);
  return { ok: s.score != null ? `Recorded: ${s.score}` : `Recorded: ${s.raw}` };
}

export async function deleteResult(resultId: string, assessmentId: string) {
  const { supabase } = await requireUser();
  await supabase.from('assessment_results').delete().eq('id', zUuid.parse(resultId));
  refresh(zUuid.parse(assessmentId));
}
