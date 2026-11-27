import 'server-only';
import { addDays, dateOf, todayIn, weekStart, type ISODate } from '../dates';
import {
  adherence, benchmarkChange, benchmarkSeries, competencyGap, dailySeries, delayedRecallRate, developmentIndex,
  goalStatus, goalsOnTrack, improvementVelocity, lastNDays, latestBenchmarkMean, minutesBy, minutesInvested,
  plannedVsActual, plateau, timeWithoutChange, trainingFrequency, trainingLoad, type GoalStatus, type MetricValue,
} from '../metrics/compute';
import { requireUser } from '../supabase/server';
import { materializeSessions, materializeWindow } from './sessions';
import type {
  Activity, Area, Assessment, AssessmentResult, AssessmentVersion, Competency, CorrectiveAction, DayPlan, Goal,
  LevelChange, Milestone, Preferences, Profile, ReviewEvent, Session,
} from '../types';

export type Db = Awaited<ReturnType<typeof requireUser>>['supabase'];

/** Throws on query errors so failures surface instead of rendering as empty data. */
export async function rows<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function loadBase() {
  const { supabase, user } = await requireUser();
  const [profile] = await rows<Profile>(supabase.from('profiles').select('*').eq('id', user.id));
  const [prefs] = await rows<Preferences>(supabase.from('user_preferences').select('*').eq('user_id', user.id));
  if (!profile || !prefs) throw new Error('Profile not initialised. Check that the bootstrap trigger ran.');
  const today = todayIn(profile.timezone);
  return { supabase, user, profile, prefs, today };
}

export interface VersionStats {
  version: AssessmentVersion;
  assessment: Assessment;
  benchmarks: number;
  practice: number;
  change: MetricValue;
  velocity: MetricValue;
  plateau: MetricValue<boolean>;
  latest: AssessmentResult | null;
}

export async function loadSnapshot() {
  const base = await loadBase();
  const { supabase, today, prefs, profile } = base;
  const since90 = addDays(today, -90);
  await ensureSessions(base);

  const [areas, competencies, goals, milestones, activities, sessions, dayPlans, assessments, versions, results, reviewEvents, actions, levelChanges] =
    await Promise.all([
      rows<Area>(supabase.from('development_areas').select('*').order('sort_order')),
      rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
      rows<Goal>(supabase.from('goals').select('*').order('sort_order')),
      rows<Milestone>(supabase.from('milestones').select('*').order('due_date')),
      rows<Activity>(supabase.from('training_activities').select('*').order('sort_order')),
      rows<Session>(supabase.from('training_sessions').select('*').gte('scheduled_date', since90).lte('scheduled_date', addDays(today, 14))),
      rows<DayPlan>(supabase.from('day_plans').select('*').gte('date', since90)),
      rows<Assessment>(supabase.from('assessments').select('*').order('name')),
      rows<AssessmentVersion>(supabase.from('assessment_versions').select('*').order('version')),
      rows<AssessmentResult>(supabase.from('assessment_results').select('*').gte('taken_at', `${addDays(today, -365)}T00:00:00Z`).order('taken_at')),
      rows<ReviewEvent>(supabase.from('review_events').select('*').gte('reviewed_at', `${addDays(today, -60)}T00:00:00Z`)),
      rows<CorrectiveAction>(supabase.from('corrective_actions').select('*').in('status', ['open', 'in_progress', 'done'])),
      rows<LevelChange>(supabase.from('competency_level_changes').select('*').gte('created_at', `${since90}T00:00:00Z`)),
    ]);

  const adhInput = (days: number) => ({ sessions, dayPlans, activities, today, window: lastNDays(today, days) });
  const w7 = lastNDays(today, 7);
  const w28 = lastNDays(today, 28);

  // Assessments by version.
  const series = benchmarkSeries(results);
  const aById = new Map(assessments.map((a) => [a.id, a]));
  const versionStats: VersionStats[] = versions.flatMap((v) => {
    const a = aById.get(v.assessment_id);
    if (!a) return [];
    const s = series.get(v.id) ?? [];
    const own = results.filter((r) => r.version_id === v.id);
    return [{
      version: v, assessment: a, benchmarks: s.length, practice: own.filter((r) => r.purpose === 'practice').length,
      change: benchmarkChange(s), velocity: improvementVelocity(s), plateau: plateau(s),
      latest: own[own.length - 1] ?? null,
    }];
  });

  // Goals.
  const goalStatuses = new Map<string, ReturnType<typeof goalStatus>>();
  for (const g of goals) goalStatuses.set(g.id, goalStatus(g, milestones.filter((m) => m.goal_id === g.id), today));
  const activeStatuses = goals.filter((g) => g.horizon !== 'vision').map((g) => goalStatuses.get(g.id)!.status as GoalStatus)
    .filter((s) => s !== 'paused' && s !== 'abandoned');

  // Learning consistency: weeks of the last 4 with learning/reading done or a review.
  const learnActs = new Set(activities.filter((a) => a.kind === 'learning' || a.kind === 'reading').map((a) => a.id));
  let learningWeeks = 0;
  for (let i = 0; i < 4; i++) {
    const ws = weekStart(addDays(today, -7 * i), prefs.week_starts_on);
    const we = addDays(ws, 6);
    const session = sessions.some((s) => s.activity_id && learnActs.has(s.activity_id) && (s.status === 'completed' || s.status === 'partial') && s.scheduled_date >= ws && s.scheduled_date <= we);
    const review = reviewEvents.some((e) => { const d = dateOf(e.reviewed_at, profile.timezone); return d >= ws && d <= we; });
    if (session || review) learningWeeks++;
  }

  const metrics = {
    adherence7: adherence(adhInput(7)),
    adherence28: adherence(adhInput(28)),
    minutes7: minutesInvested(sessions, w7),
    minutes28: minutesInvested(sessions, w28),
    frequency7: trainingFrequency(sessions, w7),
    plannedVsActual7: plannedVsActual(adhInput(7)),
    assessmentFrequency30: results.filter((r) => r.purpose === 'benchmark' && r.taken_at >= `${addDays(today, -29)}T00:00:00Z`).length,
    learningConsistency: learningWeeks,
    gap: competencyGap(competencies),
    levelIncreases90: levelChanges.filter((c) => c.to_level != null && (c.from_level == null || c.to_level > c.from_level)).length,
    recall: delayedRecallRate(reviewEvents, new Date()),
    goalsOnTrack: goalsOnTrack(activeStatuses),
    benchmarkMean: latestBenchmarkMean(results),
    load: trainingLoad(sessions, today),
  };
  const index = developmentIndex(
    { adherence: metrics.adherence28, assessment: metrics.benchmarkMean, retention: metrics.recall, goals: metrics.goalsOnTrack },
    prefs.index_weights,
  );

  const assessmentCompetency = new Map(assessments.map((a) => [a.id, a.competency_id]));
  const stalled = timeWithoutChange(sessions, results, assessmentCompetency, today);

  return {
    ...base,
    areas, competencies, goals, milestones, activities, sessions, dayPlans, assessments, versions, results,
    reviewEvents, actions, levelChanges,
    metrics, index, versionStats, goalStatuses, stalled,
    series14: dailySeries(adhInput(14)),
    series84: dailySeries(adhInput(84)),
    minutesByArea28: minutesBy(sessions, w28, 'area_id'),
    minutesByCompetency28: minutesBy(sessions, w28, 'competency_id'),
    todayPlan: dayPlans.find((d) => d.date === today) ?? null,
  };
}

/** Generates any due sessions in the standard window before reading. */
export async function ensureSessions(base: Awaited<ReturnType<typeof loadBase>>) {
  const acts = await rows<Activity>(base.supabase.from('training_activities').select('*').eq('active', true));
  const w = materializeWindow(base.today);
  await materializeSessions(base.supabase, base.user.id, base.profile.timezone, w.start, w.end, acts);
}

export type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;

export function overdueAssessments(competencies: Competency[], today: ISODate) {
  return competencies.filter((c) => c.next_assessment_due && c.next_assessment_due < today);
}
