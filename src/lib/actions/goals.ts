'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { addDays } from '../dates';
import { requireUser } from '../supabase/server';
import { dbError, parseForm, zDate, zUuid, type ActionState } from './form';

const refresh = () => { revalidatePath('/goals'); revalidatePath('/'); };
const optNum = z.coerce.number().finite().optional();

const goalSchema = z.object({
  id: zUuid.optional(),
  horizon: z.enum(['vision', 'annual', 'quarterly', 'ninety_day', 'monthly', 'weekly', 'daily']),
  parent_id: zUuid.optional(),
  area_id: zUuid.optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  success_criteria: z.string().max(2000).optional(),
  unit: z.string().max(40).optional(),
  baseline_value: optNum,
  target_value: optNum,
  start_date: zDate,
  target_date: zDate.optional(),
  checkpoints: z.preprocess((v) => v === 'on', z.boolean()),
  'competencies[]': z.array(zUuid).default([]),
  'depends_on[]': z.array(zUuid).default([]),
}).refine((g) => !g.target_date || g.target_date >= g.start_date, { message: 'target date must be on or after the start date', path: ['target_date'] });

export async function saveGoal(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(goalSchema, fd);
  if (!p.ok) return { error: p.error };
  const { id, checkpoints, 'competencies[]': comps, 'depends_on[]': deps, ...g } = p.data;
  const { supabase, user } = await requireUser();
  const row = {
    ...g, user_id: user.id, parent_id: g.parent_id && g.parent_id !== id ? g.parent_id : null, area_id: g.area_id ?? null,
    description: g.description ?? null, success_criteria: g.success_criteria ?? null, unit: g.unit ?? null,
    baseline_value: g.baseline_value ?? null, target_value: g.target_value ?? null, target_date: g.target_date ?? null,
  };
  const res = id ? await supabase.from('goals').update(row).eq('id', id).select('id').single() : await supabase.from('goals').insert(row).select('id').single();
  if (res.error) return { error: dbError(res.error) };
  const goalId = res.data.id as string;

  await supabase.from('goal_competencies').delete().eq('goal_id', goalId);
  if (comps.length) await supabase.from('goal_competencies').insert(comps.map((c) => ({ user_id: user.id, goal_id: goalId, competency_id: c })));
  await supabase.from('goal_dependencies').delete().eq('goal_id', goalId);
  const validDeps = deps.filter((d) => d !== goalId);
  if (validDeps.length) await supabase.from('goal_dependencies').insert(validDeps.map((d) => ({ user_id: user.id, goal_id: goalId, depends_on_id: d })));

  if (checkpoints && !id) {
    await supabase.from('milestones').insert([30, 60, 90].map((off) => ({
      user_id: user.id, goal_id: goalId, title: `${off}-day checkpoint`, day_offset: off, due_date: addDays(g.start_date, off),
    })));
  }
  refresh();
  return { ok: id ? 'Goal updated' : 'Goal created' };
}

const progressSchema = z.object({ goal_id: zUuid, value: z.coerce.number().finite(), note: z.string().max(1000).optional() });

export async function logGoalProgress(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(progressSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('goal_progress').insert({ user_id: user.id, goal_id: p.data.goal_id, value: p.data.value, note: p.data.note ?? null });
  if (error) return { error: dbError(error) };
  await supabase.from('goals').update({ current_value: p.data.value }).eq('id', p.data.goal_id);
  refresh();
  return { ok: 'Recorded' };
}

export async function setGoalStatus(goalId: string, status: 'paused' | 'completed' | 'abandoned' | null) {
  const id = zUuid.parse(goalId);
  z.enum(['paused', 'completed', 'abandoned']).nullable().parse(status);
  const { supabase } = await requireUser();
  await supabase.from('goals').update({ manual_status: status, completed_at: status === 'completed' ? new Date().toISOString() : null }).eq('id', id);
  refresh();
}

const milestoneSchema = z.object({ goal_id: zUuid, title: z.string().min(1).max(200), due_date: zDate, target_value: optNum });

export async function addMilestone(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(milestoneSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('milestones').insert({ ...p.data, user_id: user.id, target_value: p.data.target_value ?? null });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Milestone added' };
}

export async function toggleMilestone(milestoneId: string, done: boolean) {
  const id = zUuid.parse(milestoneId);
  const { supabase } = await requireUser();
  await supabase.from('milestones').update({ completed_at: done ? new Date().toISOString() : null }).eq('id', id);
  refresh();
}

export async function deleteGoal(goalId: string) {
  const id = zUuid.parse(goalId);
  const { supabase } = await requireUser();
  await supabase.from('goals').delete().eq('id', id);
  refresh();
}
