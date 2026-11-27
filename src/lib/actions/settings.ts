'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createServiceClient, requireUser } from '../supabase/server';
import { dbError, parseForm, zBool, zOptInt, zUuid, type ActionState } from './form';

const time = z.string().regex(/^\d{2}:\d{2}$/).optional();

const profileSchema = z.object({
  display_name: z.string().max(120).optional(),
  vision: z.string().max(4000).optional(),
  timezone: z.string().min(1).max(60).refine((tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } }, 'unknown time zone'),
  daily_minutes: zOptInt(0, 1440),
  weekly_minutes: zOptInt(0, 10080),
});

export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(profileSchema, fd);
  if (!p.ok) return { error: p.error };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('profiles').update({ ...p.data, display_name: p.data.display_name ?? null, vision: p.data.vision ?? null, daily_minutes: p.data.daily_minutes ?? null, weekly_minutes: p.data.weekly_minutes ?? null }).eq('id', user.id);
  if (error) return { error: dbError(error) };
  revalidatePath('/', 'layout');
  return { ok: 'Profile saved' };
}

const prefsSchema = z.object({
  section: z.enum(['ai', 'notifications', 'retention', 'weights']),
  ai_enabled: zBool, ai_allow_sensitive: zBool,
  ai_provider: z.enum(['anthropic', 'openai']).optional(),
  ai_daily_request_limit: zOptInt(0, 500), ai_monthly_token_budget: zOptInt(0, 50_000_000),
  ai_tone: z.enum(['direct', 'supportive', 'analytical']).optional(),
  n_daily_training: zBool, n_assessments: zBool, n_reviews_due: zBool, n_milestones: zBool, n_weekly_review: zBool, n_corrective_actions: zBool,
  daily_reminder_time: time, quiet_hours_start: time, quiet_hours_end: time,
  recording_retention_days: zOptInt(1, 3650), ai_output_retention_days: zOptInt(1, 3650),
  w_adherence: z.coerce.number().min(0).max(10).optional(), w_assessment: z.coerce.number().min(0).max(10).optional(),
  w_retention: z.coerce.number().min(0).max(10).optional(), w_goals: z.coerce.number().min(0).max(10).optional(),
  week_starts_on: zOptInt(0, 6),
});

export async function savePreferences(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(prefsSchema, fd);
  if (!p.ok) return { error: p.error };
  const d = p.data;
  const update: Record<string, unknown> =
    d.section === 'ai' ? { ai_enabled: d.ai_enabled, ai_allow_sensitive: d.ai_allow_sensitive, ai_provider: d.ai_provider ?? null, ai_daily_request_limit: d.ai_daily_request_limit ?? 20, ai_monthly_token_budget: d.ai_monthly_token_budget ?? 400000, ai_tone: d.ai_tone ?? 'direct' }
    : d.section === 'notifications' ? { notifications: { daily_training: d.n_daily_training, assessments: d.n_assessments, reviews_due: d.n_reviews_due, milestones: d.n_milestones, weekly_review: d.n_weekly_review, corrective_actions: d.n_corrective_actions }, daily_reminder_time: d.daily_reminder_time ?? null, quiet_hours_start: d.quiet_hours_start ?? null, quiet_hours_end: d.quiet_hours_end ?? null }
    : d.section === 'retention' ? { recording_retention_days: d.recording_retention_days ?? null, ai_output_retention_days: d.ai_output_retention_days ?? null }
    : { index_weights: { adherence: d.w_adherence ?? 0, assessment: d.w_assessment ?? 0, retention: d.w_retention ?? 0, goals: d.w_goals ?? 0 }, week_starts_on: d.week_starts_on ?? 1 };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('user_preferences').update(update).eq('user_id', user.id);
  if (error) return { error: dbError(error) };
  if (d.section === 'ai') await supabase.from('audit_logs').insert({ user_id: user.id, action: 'update', entity_type: 'ai_consent', details: { ai_enabled: d.ai_enabled, ai_allow_sensitive: d.ai_allow_sensitive } });
  revalidatePath('/', 'layout');
  return { ok: 'Saved' };
}

export async function saveArea(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(z.object({ name: z.string().min(1).max(80) }), fd);
  if (!p.ok) return { error: p.error };
  const slug = p.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'area';
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from('development_areas').insert({ user_id: user.id, name: p.data.name, slug, sort_order: 100 });
  if (error) return { error: error.code === '23505' ? 'An area with that name exists.' : dbError(error) };
  revalidatePath('/settings');
  return { ok: 'Area added' };
}

export async function setAreaArchived(areaId: string, archived: boolean) {
  const { supabase } = await requireUser();
  await supabase.from('development_areas').update({ archived }).eq('id', zUuid.parse(areaId));
  revalidatePath('/settings');
}

/** Permanently deletes the account: storage objects, then the auth user (every table cascades). */
export async function deleteAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  if (fd.get('confirm') !== 'DELETE') return { error: 'Type DELETE to confirm.' };
  const { supabase, user } = await requireUser();
  let admin;
  try { admin = createServiceClient(); } catch { return { error: 'Account deletion is not configured on this server (missing service key).' }; }
  // Remove stored media first; it does not cascade.
  for (let i = 0; i < 20; i++) {
    const { data: files } = await admin.storage.from('media').list(user.id, { limit: 1000 });
    if (!files?.length) break;
    await admin.storage.from('media').remove(files.map((f) => `${user.id}/${f.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: 'Deletion failed. Nothing was removed from your account data.' };
  await supabase.auth.signOut();
  redirect('/login');
}
