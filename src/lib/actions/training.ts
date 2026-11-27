'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { todayIn } from '../dates';
import { isDueOn } from '../engine/schedule';
import { requireUser } from '../supabase/server';
import type { Activity } from '../types';
import { dbError, parseForm, zBool, zDate, zOptInt, zUuid, type ActionState } from './form';

const refresh = () => { revalidatePath('/today'); revalidatePath('/board'); revalidatePath('/'); };

// Day plan -------------------------------------------------------------------------------------

const dayPlanSchema = z.object({
  date: zDate,
  mode: z.enum(['standard', 'minimum_viable', 'recovery', 'rest']),
  energy: zOptInt(1, 5),
  available_minutes: zOptInt(0, 1440),
  notes: z.string().max(2000).optional(),
});

export async function saveDayPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(dayPlanSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('day_plans').upsert({ user_id: user.id, ...p.data, energy: p.data.energy ?? null, available_minutes: p.data.available_minutes ?? null, notes: p.data.notes ?? null }, { onConflict: 'user_id,date' });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Saved' };
}

// Sessions -------------------------------------------------------------------------------------

export async function quickComplete(sessionId: string) {
  const id = zUuid.parse(sessionId);
  const { supabase } = await requireUser();
  const { data: s } = await supabase.from('training_sessions').select('planned_minutes, actual_minutes').eq('id', id).single();
  await supabase.from('training_sessions').update({
    status: 'completed', completed_at: new Date().toISOString(), actual_minutes: s?.actual_minutes ?? s?.planned_minutes ?? null,
  }).eq('id', id);
  refresh();
}

export async function startSession(sessionId: string) {
  const id = zUuid.parse(sessionId);
  const { supabase } = await requireUser();
  await supabase.from('training_sessions').update({ status: 'in_progress', started_at: new Date().toISOString() }).eq('id', id);
  refresh();
}

export async function stopSession(sessionId: string, elapsedSeconds: number) {
  const id = zUuid.parse(sessionId);
  const minutes = Math.max(1, Math.min(1440, Math.round(z.number().min(0).parse(elapsedSeconds) / 60)));
  const { supabase } = await requireUser();
  await supabase.from('training_sessions').update({ status: 'completed', completed_at: new Date().toISOString(), actual_minutes: minutes }).eq('id', id);
  refresh();
}

const logSchema = z.object({
  id: zUuid,
  status: z.enum(['completed', 'partial', 'skipped', 'planned']),
  actual_minutes: zOptInt(0, 1440),
  quality: zOptInt(1, 5),
  difficulty: zOptInt(1, 5),
  focus: zOptInt(1, 5),
  notes: z.string().max(8000).optional(),
  evidence_url: z.string().url().max(2000).optional().or(z.literal('').transform(() => undefined)),
});

export async function logSession(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(logSchema, fd);
  if (!p.ok) return { error: p.error };
  const { id, ...v } = p.data;
  if ((v.status === 'completed' || v.status === 'partial') && v.actual_minutes == null) return { error: 'Enter the actual minutes for completed or partial sessions.' };
  const { supabase } = await requireUser();
  const { error } = await supabase.from('training_sessions').update({
    status: v.status, actual_minutes: v.status === 'skipped' || v.status === 'planned' ? null : v.actual_minutes,
    quality: v.quality ?? null, difficulty: v.difficulty ?? null, focus: v.focus ?? null, notes: v.notes ?? null, evidence_url: v.evidence_url ?? null,
    completed_at: v.status === 'completed' || v.status === 'partial' ? new Date().toISOString() : null,
  }).eq('id', id);
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Logged' };
}

export async function rescheduleSession(sessionId: string, toDate: string) {
  const id = zUuid.parse(sessionId);
  const date = zDate.parse(toDate);
  const { supabase, user } = await requireUser();
  const { data: s, error } = await supabase.from('training_sessions').select('*').eq('id', id).single();
  if (error || !s) throw new Error('Session not found');
  if (s.scheduled_date === date) return;
  await supabase.from('training_sessions').update({ status: 'rescheduled', rescheduled_to: date }).eq('id', id);
  await supabase.from('training_sessions').insert({
    user_id: user.id, activity_id: s.activity_id, area_id: s.area_id, competency_id: s.competency_id, title: s.title,
    scheduled_date: date, planned_minutes: s.planned_minutes, sort_order: s.sort_order, rescheduled_from: id,
  });
  refresh();
}

export async function reorderSessions(ids: string[]) {
  const list = z.array(zUuid).max(100).parse(ids);
  const { supabase } = await requireUser();
  await Promise.all(list.map((id, i) => supabase.from('training_sessions').update({ sort_order: i }).eq('id', id)));
  refresh();
}

const adHocSchema = z.object({
  title: z.string().min(1).max(160),
  date: zDate,
  area_id: zUuid.optional(),
  competency_id: zUuid.optional(),
  planned_minutes: zOptInt(1, 600),
});

export async function addAdHocSession(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(adHocSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('training_sessions').insert({
    user_id: user.id, title: p.data.title, scheduled_date: p.data.date, area_id: p.data.area_id ?? null,
    competency_id: p.data.competency_id ?? null, planned_minutes: p.data.planned_minutes ?? null, sort_order: 99,
  });
  if (error) return { error: dbError(error) };
  refresh();
  return { ok: 'Added' };
}

export async function deleteSession(sessionId: string) {
  const id = zUuid.parse(sessionId);
  const { supabase } = await requireUser();
  await supabase.from('training_sessions').delete().eq('id', id).is('activity_id', null);
  refresh();
}

// Standard work (activities) ---------------------------------------------------------------------

const activitySchema = z.object({
  id: zUuid.optional(),
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  kind: z.enum(['practice', 'learning', 'assessment', 'workout', 'review', 'reading', 'reflection']),
  area_id: zUuid.optional(),
  competency_id: zUuid.optional(),
  goal_id: zUuid.optional(),
  depends_on_activity_id: zUuid.optional(),
  recurrence: z.enum(['once', 'daily', 'weekdays', 'weekly']),
  'days[]': z.array(z.coerce.number().int().min(0).max(6)).default([]),
  one_time_date: zDate.optional(),
  planned_minutes: z.coerce.number().int().min(1).max(600),
  minimum_minutes: zOptInt(1, 600),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  is_essential: zBool,
  weekly_target_sessions: zOptInt(1, 21),
  preferred_start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
}).superRefine((a, ctx) => {
  if (a.recurrence === 'weekly' && a['days[]'].length === 0) ctx.addIssue({ code: 'custom', path: ['days'], message: 'pick at least one day' });
  if (a.recurrence === 'once' && !a.one_time_date) ctx.addIssue({ code: 'custom', path: ['one_time_date'], message: 'pick a date' });
  if (a.minimum_minutes && a.minimum_minutes > a.planned_minutes) ctx.addIssue({ code: 'custom', path: ['minimum_minutes'], message: 'cannot exceed planned minutes' });
});

export async function saveActivity(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(activitySchema, fd);
  if (!p.ok) return { error: p.error };
  const { id, 'days[]': days, ...a } = p.data;
  const { supabase, user } = await requireUser();
  const row = {
    ...a, user_id: user.id, recurrence_days: a.recurrence === 'weekly' ? days : [],
    one_time_date: a.recurrence === 'once' ? a.one_time_date : null,
    description: a.description ?? null, area_id: a.area_id ?? null, competency_id: a.competency_id ?? null, goal_id: a.goal_id ?? null,
    depends_on_activity_id: a.depends_on_activity_id && a.depends_on_activity_id !== id ? a.depends_on_activity_id : null,
    minimum_minutes: a.minimum_minutes ?? null, weekly_target_sessions: a.weekly_target_sessions ?? null, preferred_start: a.preferred_start ?? null,
  };
  const res = id
    ? await supabase.from('training_activities').update(row).eq('id', id).select('*').single()
    : await supabase.from('training_activities').insert(row).select('*').single();
  if (res.error) return { error: dbError(res.error) };

  if (id) {
    // Keep future, untouched sessions in step with the new definition.
    const { data: prof } = await supabase.from('profiles').select('timezone').eq('id', user.id).single();
    const today = todayIn(prof?.timezone ?? 'UTC');
    const act = res.data as Activity;
    const { data: future } = await supabase.from('training_sessions').select('id, scheduled_date').eq('activity_id', id).eq('status', 'planned').gte('scheduled_date', today).is('rescheduled_from', null);
    const stale = (future ?? []).filter((s: { scheduled_date: string }) => !isDueOn(act, s.scheduled_date)).map((s: { id: string }) => s.id);
    if (stale.length) await supabase.from('training_sessions').delete().in('id', stale);
    await supabase.from('training_sessions').update({ title: act.title, planned_minutes: act.planned_minutes, area_id: act.area_id, competency_id: act.competency_id })
      .eq('activity_id', id).eq('status', 'planned').gte('scheduled_date', today);
  }
  refresh();
  return { ok: id ? 'Activity updated' : 'Activity added' };
}

export async function setActivityActive(activityId: string, active: boolean) {
  const id = zUuid.parse(activityId);
  const { supabase, user } = await requireUser();
  await supabase.from('training_activities').update({ active }).eq('id', id);
  if (!active) {
    const { data: prof } = await supabase.from('profiles').select('timezone').eq('id', user.id).single();
    await supabase.from('training_sessions').delete().eq('activity_id', id).eq('status', 'planned').gt('scheduled_date', todayIn(prof?.timezone ?? 'UTC'));
  }
  refresh();
}
