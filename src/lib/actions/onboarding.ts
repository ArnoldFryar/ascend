'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { addDays, todayIn } from '../dates';
import { requireUser } from '../supabase/server';
import { dbError, formObject, type ActionState } from './form';

const BASELINES: Record<string, { name: string; methodology: string; scoring: 'rubric' | 'percent' }> = {
  communication: { name: 'Two-minute impromptu speech', methodology: 'Unseen prompt, 30 s preparation, 2 min speaking, recorded. Scored on a 5-criterion rubric (structure, main point, support, close, delivery), 1-4 points each.', scoring: 'rubric' },
  memory: { name: 'Word list recall', methodology: '20 unrelated words studied for 2 minutes. Free recall immediately and after 24 hours. Score = words recalled / 20.', scoring: 'percent' },
  vocabulary: { name: 'Precise word retrieval', methodology: '20 definitions, 10 s each, produce the precise word. Score = correct / 20.', scoring: 'percent' },
  cognitive: { name: 'Digit span', methodology: 'Forward and backward digit span, two trials per length. Score = longest span passed, as a percentage of 12.', scoring: 'percent' },
  leadership: { name: 'Leadership scenario', methodology: 'Three-minute response to an unseen team-change scenario, scored on a 5-criterion rubric by a peer or manager where possible.', scoring: 'rubric' },
};

const schema = z.object({
  display_name: z.string().max(120).optional(),
  timezone: z.string().max(60).default('America/New_York'),
  vision: z.string().max(4000).optional(),
  priorities: z.string().max(2000).optional(),
  'areas[]': z.array(z.string().max(60)).min(1, 'choose at least one development area').max(16),
  custom_area: z.string().max(80).optional(),
  daily_minutes: z.coerce.number().int().min(10).max(600),
  weekly_minutes: z.coerce.number().int().min(30).max(5000),
  'methods[]': z.array(z.string().max(40)).default([]),
  'apps[]': z.array(z.string().max(40)).default([]),
  courses: z.string().max(4000).optional(),
  'baseline[]': z.array(z.string().max(60)).default([]),
  goal_1: z.string().max(200).optional(), goal_1_area: z.string().max(60).optional(), goal_1_criteria: z.string().max(1000).optional(),
  goal_2: z.string().max(200).optional(), goal_2_area: z.string().max(60).optional(), goal_2_criteria: z.string().max(1000).optional(),
  goal_3: z.string().max(200).optional(), goal_3_area: z.string().max(60).optional(), goal_3_criteria: z.string().max(1000).optional(),
});

const KIND_BY_AREA: Record<string, 'practice' | 'learning' | 'reading' | 'workout'> = {
  reading: 'reading', fitness: 'workout', 'computer-science': 'learning', ai: 'learning', professional: 'learning',
};

export async function completeOnboarding(_: ActionState, fd: FormData): Promise<ActionState> {
  const r = schema.safeParse(formObject(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? 'Check the form.' };
  const d = r.data;
  const { supabase, user } = await requireUser();
  const uid = user.id;
  const today = todayIn(d.timezone);

  try {
    const { error: pe } = await supabase.from('profiles').update({
      display_name: d.display_name ?? null, timezone: d.timezone, vision: d.vision ?? null,
      daily_minutes: d.daily_minutes, weekly_minutes: d.weekly_minutes,
      learning_methods: d['methods[]'], existing_apps: d['apps[]'],
    }).eq('id', uid);
    if (pe) throw pe;

    // Areas: keep chosen defaults, archive the rest, add a custom one.
    const { data: areas, error: ae } = await supabase.from('development_areas').select('id, slug, name');
    if (ae) throw ae;
    const chosen = new Set(d['areas[]']);
    const archive = (areas ?? []).filter((a) => !chosen.has(a.slug)).map((a) => a.id);
    if (archive.length) await supabase.from('development_areas').update({ archived: true }).in('id', archive);
    const selected = (areas ?? []).filter((a) => chosen.has(a.slug)).sort((a, b) => d['areas[]'].indexOf(a.slug) - d['areas[]'].indexOf(b.slug));
    if (d.custom_area) {
      const slug = d.custom_area.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'custom';
      const { data: ca } = await supabase.from('development_areas').upsert({ user_id: uid, name: d.custom_area, slug, sort_order: 50 }, { onConflict: 'user_id,slug' }).select('id, slug, name').single();
      if (ca) selected.push(ca);
    }

    // One competency per area, unassessed. Top three are high priority.
    const { data: fw } = await supabase.from('competency_frameworks').select('id').limit(1).single();
    const { data: comps, error: ce } = await supabase.from('competencies').insert(selected.map((a, i) => ({
      user_id: uid, framework_id: fw?.id ?? null, area_id: a.id, name: a.name, target_level: 3,
      priority: i < 3 ? 'high' : 'medium', description: `Overall ${a.name.toLowerCase()} capability. Add criteria and subskills in the Competency Matrix.`,
    }))).select('id, area_id');
    if (ce) throw ce;
    const compByArea = new Map((comps ?? []).map((c) => [c.area_id, c.id]));

    // Initial plan: fits the daily budget and the weekly capacity.
    const { data: plan, error: ple } = await supabase.from('training_plans').insert({ user_id: uid, name: 'Initial development plan', weekly_target_minutes: d.weekly_minutes, start_date: today }).select('id').single();
    if (ple) throw ple;
    const n = selected.length;
    const top = selected.slice(0, Math.min(3, n));
    const rest = selected.slice(3);
    const perTop = Math.max(10, Math.floor(d.daily_minutes / Math.max(top.length, 1) / 5) * 5);
    // Top areas on weekdays; the rest rotate across the week, one or two per day.
    let weekly = perTop * top.length * 5;
    const restMinutes = 20;
    weekly += rest.length * restMinutes * 2;
    const scale = weekly > d.weekly_minutes ? d.weekly_minutes / weekly : 1;
    const rnd = (m: number) => Math.max(10, Math.round((m * scale) / 5) * 5);
    const activities = [
      ...top.map((a, i) => ({
        user_id: uid, plan_id: plan!.id, area_id: a.id, competency_id: compByArea.get(a.id) ?? null,
        title: `${a.name} practice`, kind: KIND_BY_AREA[a.slug] ?? 'practice', recurrence: 'weekdays', recurrence_days: [],
        planned_minutes: rnd(perTop), priority: 'high', is_essential: i === 0, minimum_minutes: i === 0 ? 10 : null, weekly_target_sessions: 5, sort_order: i,
      })),
      ...rest.map((a, i) => ({
        user_id: uid, plan_id: plan!.id, area_id: a.id, competency_id: compByArea.get(a.id) ?? null,
        title: `${a.name} session`, kind: KIND_BY_AREA[a.slug] ?? 'practice', recurrence: 'weekly',
        recurrence_days: [[2, 4], [1, 6], [3, 6], [2, 5], [1, 4]][i % 5],
        planned_minutes: rnd(restMinutes), priority: 'medium', is_essential: false, weekly_target_sessions: 2, sort_order: 10 + i,
      })),
    ];
    const { error: acte } = await supabase.from('training_activities').insert(activities);
    if (acte) throw acte;

    // Goals: 90-day horizon with 30/60/90 checkpoints.
    for (const k of [1, 2, 3] as const) {
      const title = d[`goal_${k}`];
      if (!title) continue;
      const area = selected.find((a) => a.slug === d[`goal_${k}_area`]);
      const { data: g, error: ge } = await supabase.from('goals').insert({
        user_id: uid, horizon: 'ninety_day', title, success_criteria: d[`goal_${k}_criteria`] ?? null,
        area_id: area?.id ?? null, start_date: today, target_date: addDays(today, 90), sort_order: k,
      }).select('id').single();
      if (ge) throw ge;
      await supabase.from('milestones').insert([30, 60, 90].map((off) => ({ user_id: uid, goal_id: g!.id, title: `${off}-day checkpoint`, day_offset: off, due_date: addDays(today, off) })));
      const comp = area ? compByArea.get(area.id) : undefined;
      if (comp) await supabase.from('goal_competencies').insert({ user_id: uid, goal_id: g!.id, competency_id: comp });
    }

    // Baselines requested now; the rest can be added later.
    for (const slug of d['baseline[]']) {
      const area = selected.find((a) => a.slug === slug);
      if (!area) continue;
      const spec = BASELINES[slug] ?? { name: `${area.name} baseline`, methodology: 'Describe how this baseline is measured before recording the first result.', scoring: 'percent' as const };
      const { data: a, error: be } = await supabase.from('assessments').insert({
        user_id: uid, name: spec.name, kind: 'baseline', scoring_method: spec.scoring, area_id: area.id, competency_id: compByArea.get(area.id) ?? null, recurrence_days: 30,
      }).select('id').single();
      if (be) throw be;
      const { data: v } = await supabase.from('assessment_versions').insert({ user_id: uid, assessment_id: a!.id, version: 1, methodology: spec.methodology, difficulty: 3 }).select('id').single();
      if (spec.scoring === 'rubric' && v) {
        await supabase.from('assessment_rubrics').insert(['Structure', 'Main point', 'Support', 'Close', 'Delivery'].map((c, i) => ({ user_id: uid, version_id: v.id, criterion: c, max_points: 4, sort_order: i })));
      }
    }

    for (const line of (d.courses ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 20)) {
      await supabase.from('learning_resources').insert({ user_id: uid, kind: 'course', title: line.slice(0, 200), status: 'active', started_at: today });
    }

    const { error: fe } = await supabase.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', uid);
    if (fe) throw fe;
  } catch (e) {
    return { error: dbError(e as { message: string; code?: string }, 'Setup could not be saved. Try again.') };
  }
  redirect('/today');
}
