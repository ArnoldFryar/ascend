'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '../supabase/server';
import { dbError, parseForm, zDate, zOptInt, zUuid, type ActionState } from './form';

const refresh = (id?: string) => { revalidatePath('/competencies'); if (id) revalidatePath(`/competencies/${id}`); revalidatePath('/'); };

const compSchema = z.object({
  id: zUuid.optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(4000).optional(),
  area_id: zUuid.optional(),
  parent_id: zUuid.optional(),
  required_skills: z.string().max(2000).optional(),
  target_level: z.coerce.number().int().min(1).max(5),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  assessment_interval_days: zOptInt(1, 365),
  next_assessment_due: zDate.optional(),
});

export async function saveCompetency(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(compSchema, fd);
  if (!p.ok) return { error: p.error };
  const { id, required_skills, ...c } = p.data;
  const { supabase, user } = await requireUser();
  const row = {
    ...c, user_id: user.id, description: c.description ?? null, area_id: c.area_id ?? null,
    parent_id: c.parent_id && c.parent_id !== id ? c.parent_id : null,
    required_skills: (required_skills ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30),
    assessment_interval_days: c.assessment_interval_days ?? 30, next_assessment_due: c.next_assessment_due ?? null,
  };
  const res = id ? await supabase.from('competencies').update(row).eq('id', id) : await supabase.from('competencies').insert(row);
  if (res.error) return { error: dbError(res.error) };
  refresh(id);
  return { ok: id ? 'Saved' : 'Competency added' };
}

const criterionSchema = z.object({
  competency_id: zUuid, level: z.coerce.number().int().min(1).max(5),
  description: z.string().min(3).max(1000), evidence_required: z.string().max(1000).optional(),
});

export async function addCriterion(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(criterionSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('competency_criteria').insert({ ...p.data, user_id: user.id, evidence_required: p.data.evidence_required ?? null });
  if (error) return { error: dbError(error) };
  refresh(p.data.competency_id);
  return { ok: 'Criterion added' };
}

export async function deleteCriterion(criterionId: string, competencyId: string) {
  const { supabase } = await requireUser();
  await supabase.from('competency_criteria').delete().eq('id', zUuid.parse(criterionId));
  refresh(zUuid.parse(competencyId));
}

const evidenceSchema = z.object({
  competency_id: zUuid, criterion_id: zUuid.optional(),
  kind: z.enum(['assessment_result', 'recording', 'document', 'external_evaluation', 'observation']),
  title: z.string().min(1).max(200), description: z.string().max(4000).optional(),
  assessment_result_id: zUuid.optional(), url: z.string().url().max(2000).optional(), observed_at: zDate.optional(),
}).refine((e) => e.kind !== 'assessment_result' || !!e.assessment_result_id, { message: 'choose the assessment result', path: ['assessment_result_id'] });

export async function addEvidence(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(evidenceSchema, fd);
  if (!p.ok) return { error: p.error };
  const e = p.data;
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('competency_evidence').insert({
    user_id: user.id, competency_id: e.competency_id, criterion_id: e.criterion_id ?? null, kind: e.kind, title: e.title,
    description: e.description ?? null, assessment_result_id: e.assessment_result_id ?? null, url: e.url ?? null,
    observed_at: e.observed_at ? `${e.observed_at}T12:00:00Z` : new Date().toISOString(),
  });
  if (error) return { error: dbError(error) };
  refresh(e.competency_id);
  return { ok: 'Evidence added' };
}

const levelSchema = z.object({
  competency_id: zUuid,
  to_level: z.union([z.literal('none'), z.coerce.number().int().min(1).max(5)]),
  rationale: z.string().min(10, 'explain the decision in at least 10 characters').max(4000),
  'evidence[]': z.array(zUuid).default([]),
});

/** Calls the database function, which enforces: criteria defined for the level, every criterion evidenced, evidence cited. */
export async function recordLevel(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(levelSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc('record_competency_level', {
    p_competency_id: p.data.competency_id, p_to_level: p.data.to_level === 'none' ? null : p.data.to_level,
    p_rationale: p.data.rationale, p_evidence_ids: p.data['evidence[]'],
  });
  if (error) return { error: dbError(error, 'The level could not be recorded.') };
  refresh(p.data.competency_id);
  return { ok: 'Level recorded' };
}

export async function addPrerequisite(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(z.object({ competency_id: zUuid, prerequisite_id: zUuid, min_level: z.coerce.number().int().min(1).max(5) }), fd);
  if (!p.ok) return { error: p.error };
  if (p.data.competency_id === p.data.prerequisite_id) return { error: 'A competency cannot be its own prerequisite.' };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('competency_prerequisites').insert({ ...p.data, user_id: user.id });
  if (error) return { error: dbError(error) };
  refresh(p.data.competency_id);
  return { ok: 'Added' };
}

export async function archiveCompetency(competencyId: string, archived: boolean) {
  const { supabase } = await requireUser();
  await supabase.from('competencies').update({ archived }).eq('id', zUuid.parse(competencyId));
  refresh();
}
