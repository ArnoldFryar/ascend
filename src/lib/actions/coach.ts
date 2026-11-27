'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runCoach, type CoachKind } from '../ai/coach';
import { planAdjustmentSchema } from '../ai/schemas';
import { loadSnapshot } from '../data/snapshot';
import { requireUser } from '../supabase/server';
import { zUuid, type ActionState } from './form';

export async function generateCoach(_: ActionState, fd: FormData): Promise<ActionState> {
  const kind = z.enum(['daily_briefing', 'weekly_report', 'plan_adjustment']).safeParse(fd.get('kind'));
  if (!kind.success) return { error: 'Unknown request.' };
  const snapshot = await loadSnapshot();
  const r = await runCoach(snapshot, kind.data as CoachKind);
  revalidatePath('/coach');
  return r.ok ? { ok: 'Done' } : { error: r.message };
}

export async function decideRecommendation(id: string, decision: 'accepted' | 'dismissed') {
  const rid = zUuid.parse(id);
  z.enum(['accepted', 'dismissed']).parse(decision);
  const { supabase } = await requireUser();
  await supabase.from('ai_recommendations').update({ status: decision, decided_at: new Date().toISOString() }).eq('id', rid).eq('status', 'proposed');
  revalidatePath('/coach');
}

/** Applies an approved plan adjustment. Re-validates the stored output and every referenced activity. */
export async function applyPlanAdjustment(id: string): Promise<ActionState> {
  const rid = zUuid.parse(id);
  const { supabase, user } = await requireUser();
  const { data: rec } = await supabase.from('ai_recommendations').select('*').eq('id', rid).single();
  if (!rec || rec.kind !== 'plan_adjustment' || rec.status !== 'proposed') return { error: 'This recommendation can no longer be applied.' };
  const parsed = planAdjustmentSchema.safeParse(rec.output);
  if (!parsed.success) return { error: 'Stored recommendation is invalid.' };
  const { data: acts } = await supabase.from('training_activities').select('id');
  const owned = new Set((acts ?? []).map((a: { id: string }) => a.id));
  for (const c of parsed.data.changes) {
    if (c.activity_id && !owned.has(c.activity_id)) return { error: 'A referenced activity no longer exists.' };
  }
  for (const c of parsed.data.changes) {
    if (c.type === 'reduce_minutes' || c.type === 'increase_minutes') await supabase.from('training_activities').update({ planned_minutes: c.minutes }).eq('id', c.activity_id!);
    if (c.type === 'pause_activity') await supabase.from('training_activities').update({ active: false }).eq('id', c.activity_id!);
    if (c.type === 'add_activity') {
      await supabase.from('training_activities').insert({
        user_id: user.id, title: c.title!, kind: 'practice', recurrence: 'weekly', recurrence_days: c.days!, planned_minutes: c.minutes!,
        competency_id: c.competency_id ?? null, description: `Added from AI recommendation: ${c.rationale}`,
      });
    }
  }
  await supabase.from('ai_recommendations').update({ status: 'applied', decided_at: new Date().toISOString() }).eq('id', rid);
  revalidatePath('/coach'); revalidatePath('/board'); revalidatePath('/today');
  return { ok: 'Plan updated' };
}
