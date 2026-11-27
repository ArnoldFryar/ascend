/**
 * Pure metric calculations. Each function implements the methodology text in definitions.ts.
 * Nothing here estimates or fills gaps: when the minimum data isn't there, the result says so.
 */
import { addDays, dateRange, diffDays, type ISODate } from '../dates';
import type { Activity, AssessmentResult, Competency, DayPlan, Goal, Milestone, ReviewEvent, Session } from '../types';

export type MetricValue<T = number> =
  | { ok: true; value: T; n: number; note?: string }
  | { ok: false; reason: string; n: number };

const insufficient = (reason: string, n = 0): MetricValue<never> => ({ ok: false, reason, n });

const round1 = (x: number) => Math.round(x * 10) / 10;

// Training ------------------------------------------------------------------------------

export interface Window { start: ISODate; end: ISODate }

export const lastNDays = (today: ISODate, n: number): Window => ({ start: addDays(today, -(n - 1)), end: today });

type SessionLite = Pick<Session, 'scheduled_date' | 'status' | 'planned_minutes' | 'actual_minutes' | 'activity_id' | 'area_id' | 'competency_id'>;

/** Credit for a planned session, or null when it is excluded from adherence. */
export function sessionCredit(
  s: SessionLite,
  today: ISODate,
  dayMode: DayPlan['mode'] | undefined,
  essential: boolean,
): number | null {
  if (!s.activity_id) return null; // ad hoc work is extra, not planned
  if (s.status === 'rescheduled') return null;
  if (dayMode === 'recovery' || dayMode === 'rest') return null;
  if (dayMode === 'minimum_viable' && !essential) return null;
  switch (s.status) {
    case 'completed': return 1;
    case 'partial': return 0.5;
    case 'skipped':
    case 'missed': return 0;
    case 'planned':
    case 'in_progress':
      return s.scheduled_date < today ? 0 : null; // past and never resolved = missed; today/future = unresolved
  }
}

export interface AdherenceInput {
  sessions: SessionLite[];
  dayPlans: Pick<DayPlan, 'date' | 'mode'>[];
  activities: Pick<Activity, 'id' | 'is_essential'>[];
  today: ISODate;
  window: Window;
}

function resolved(input: AdherenceInput) {
  const modes = new Map(input.dayPlans.map((d) => [d.date, d.mode]));
  const essential = new Map(input.activities.map((a) => [a.id, a.is_essential]));
  const out: { s: SessionLite; credit: number }[] = [];
  for (const s of input.sessions) {
    if (s.scheduled_date < input.window.start || s.scheduled_date > input.window.end) continue;
    const credit = sessionCredit(s, input.today, modes.get(s.scheduled_date), essential.get(s.activity_id ?? '') ?? false);
    if (credit !== null) out.push({ s, credit });
  }
  return out;
}

export function adherence(input: AdherenceInput): MetricValue {
  const r = resolved(input);
  if (r.length < 3) return insufficient('Fewer than 3 planned sessions have been completed, skipped, or missed in this window.', r.length);
  return { ok: true, value: round1((r.reduce((a, x) => a + x.credit, 0) / r.length) * 100), n: r.length };
}

export function plannedVsActual(input: AdherenceInput): MetricValue {
  const r = resolved(input).filter((x) => (x.s.planned_minutes ?? 0) > 0);
  if (r.length < 3) return insufficient('Fewer than 3 resolved planned sessions with planned minutes.', r.length);
  const planned = r.reduce((a, x) => a + (x.s.planned_minutes ?? 0), 0);
  const actual = r.reduce((a, x) => a + (x.s.actual_minutes ?? 0), 0);
  return { ok: true, value: round1((actual / planned) * 100), n: r.length };
}

const isDone = (s: Pick<Session, 'status'>) => s.status === 'completed' || s.status === 'partial';

export function minutesInvested(sessions: SessionLite[], w: Window): MetricValue {
  const done = sessions.filter((s) => isDone(s) && s.scheduled_date >= w.start && s.scheduled_date <= w.end);
  const withActual = done.filter((s) => s.actual_minutes != null);
  if (done.length === 0) return insufficient('No completed sessions in this window.');
  const value = withActual.reduce((a, s) => a + (s.actual_minutes ?? 0), 0);
  const missing = done.length - withActual.length;
  return { ok: true, value, n: withActual.length, note: missing ? `${missing} completed session(s) have no actual time logged and are not counted.` : undefined };
}

export function trainingFrequency(sessions: SessionLite[], w: Window): MetricValue {
  const days = new Set(sessions.filter((s) => isDone(s) && s.scheduled_date >= w.start && s.scheduled_date <= w.end).map((s) => s.scheduled_date));
  return { ok: true, value: days.size, n: days.size };
}

export interface DailyPoint { date: ISODate; planned: number; done: number; minutes: number; excluded: boolean; resolved: number; credit: number | null }

export function dailySeries(input: AdherenceInput): DailyPoint[] {
  const modes = new Map(input.dayPlans.map((d) => [d.date, d.mode]));
  const essential = new Map(input.activities.map((a) => [a.id, a.is_essential]));
  return dateRange(input.window.start, input.window.end).map((date) => {
    const day = input.sessions.filter((s) => s.scheduled_date === date);
    const mode = modes.get(date);
    const credits = day.map((s) => sessionCredit(s, input.today, mode, essential.get(s.activity_id ?? '') ?? false)).filter((c): c is number => c !== null);
    return {
      resolved: credits.length,
      credit: credits.length ? credits.reduce((a, b) => a + b, 0) / credits.length : null,
      date,
      planned: day.filter((s) => s.activity_id && s.status !== 'rescheduled').length,
      done: day.filter(isDone).length,
      minutes: day.filter(isDone).reduce((a, s) => a + (s.actual_minutes ?? 0), 0),
      excluded: mode === 'recovery' || mode === 'rest',
    };
  });
}

export function minutesBy<K extends 'area_id' | 'competency_id'>(sessions: SessionLite[], w: Window, key: K): Map<string | null, number> {
  const m = new Map<string | null, number>();
  for (const s of sessions) {
    if (!isDone(s) || s.scheduled_date < w.start || s.scheduled_date > w.end) continue;
    m.set(s[key], (m.get(s[key]) ?? 0) + (s.actual_minutes ?? 0));
  }
  return m;
}

/** Recent load vs habitual load. Reported, never used to prescribe intensity. */
export function trainingLoad(sessions: SessionLite[], today: ISODate): MetricValue<{ recentDaily: number; baselineDaily: number; ratio: number }> {
  const recent = minutesInvested(sessions, { start: addDays(today, -3), end: addDays(today, -1) });
  const base = minutesInvested(sessions, { start: addDays(today, -31), end: addDays(today, -4) });
  if (!base.ok || base.value === 0) return insufficient('Needs at least four weeks of logged training to compare against.');
  const recentDaily = recent.ok ? recent.value / 3 : 0;
  const baselineDaily = base.value / 28;
  return { ok: true, value: { recentDaily: round1(recentDaily), baselineDaily: round1(baselineDaily), ratio: round1(recentDaily / baselineDaily) }, n: base.n };
}

// Assessments --------------------------------------------------------------------------------

type ResultLite = Pick<AssessmentResult, 'id' | 'version_id' | 'assessment_id' | 'purpose' | 'score_pct' | 'taken_at'>;

/** Benchmark results grouped by version, oldest first. Practice results never enter trends. */
export function benchmarkSeries(results: ResultLite[]): Map<string, ResultLite[]> {
  const m = new Map<string, ResultLite[]>();
  for (const r of results) {
    if (r.purpose !== 'benchmark' || r.score_pct == null) continue;
    const list = m.get(r.version_id) ?? [];
    list.push(r);
    m.set(r.version_id, list);
  }
  for (const list of m.values()) list.sort((a, b) => a.taken_at.localeCompare(b.taken_at));
  return m;
}

export function benchmarkChange(series: ResultLite[]): MetricValue {
  const s = series.filter((r) => r.score_pct != null);
  if (s.length < 2) return insufficient('Needs at least 2 benchmark results of the same version.', s.length);
  const baseline = s.length >= 3 ? (s[0]!.score_pct! + s[1]!.score_pct!) / 2 : s[0]!.score_pct!;
  return { ok: true, value: round1(s[s.length - 1]!.score_pct! - baseline), n: s.length };
}

const daysBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;

export function improvementVelocity(series: ResultLite[]): MetricValue {
  const s = series.filter((r) => r.score_pct != null);
  if (s.length < 3) return insufficient('Needs at least 3 benchmark results of the same version.', s.length);
  const span = daysBetween(s[0]!.taken_at, s[s.length - 1]!.taken_at);
  if (span < 14) return insufficient('Benchmarks must span at least 14 days.', s.length);
  const xs = s.map((r) => daysBetween(s[0]!.taken_at, r.taken_at));
  const ys = s.map((r) => r.score_pct!);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i]! - my); den += (x - mx) ** 2; });
  return { ok: true, value: round1((num / den) * 30), n: s.length };
}

export function plateau(series: ResultLite[]): MetricValue<boolean> {
  const s = series.filter((r) => r.score_pct != null);
  if (s.length < 4) return insufficient('Needs at least 4 benchmark results of the same version.', s.length);
  const last = s.slice(-4);
  if (daysBetween(last[0]!.taken_at, last[3]!.taken_at) < 21) return insufficient('The last 4 benchmarks span less than 21 days.', s.length);
  const scores = last.map((r) => r.score_pct!);
  const range = Math.max(...scores) - Math.min(...scores);
  return { ok: true, value: range <= 5, n: 4, note: `Range of last 4 benchmarks: ${round1(range)} pts.` };
}

// Retention ---------------------------------------------------------------------------------

export function delayedRecallRate(events: Pick<ReviewEvent, 'grade' | 'days_since_last' | 'reviewed_at'>[], now: Date): MetricValue {
  const since = now.getTime() - 30 * 86_400_000;
  const delayed = events.filter((e) => new Date(e.reviewed_at).getTime() >= since && e.days_since_last != null && e.days_since_last >= 1);
  if (delayed.length < 20) return insufficient('Needs at least 20 reviews taken a day or more after the previous one, in the last 30 days.', delayed.length);
  return { ok: true, value: round1((delayed.filter((e) => e.grade >= 3).length / delayed.length) * 100), n: delayed.length };
}

// Competencies ---------------------------------------------------------------------------------

export function competencyGap(comps: Pick<Competency, 'current_level' | 'target_level' | 'archived'>[]): MetricValue & { unassessed: number } {
  const active = comps.filter((c) => !c.archived);
  const assessed = active.filter((c) => c.current_level != null);
  const unassessed = active.length - assessed.length;
  if (assessed.length === 0) return { ...insufficient('No competency has been assessed yet.'), unassessed };
  const value = assessed.reduce((a, c) => a + Math.max(c.target_level - c.current_level!, 0), 0);
  return { ok: true, value, n: assessed.length, unassessed };
}

// Goals -----------------------------------------------------------------------------------------

export type GoalStatus = 'on_track' | 'behind' | 'at_risk' | 'completed' | 'paused' | 'abandoned' | 'not_measurable' | 'no_data' | 'achieved';

export const GOAL_STATUS_RULES = [
  'Paused, completed, and abandoned are set by you.',
  'Not measurable: no target date, or neither a numeric target nor milestones.',
  'Numeric goals: expected progress = days elapsed / total days; actual progress = (current - baseline) / (target - baseline).',
  'Achieved: actual progress reached 100% (mark it completed when you agree).',
  'On track: actual is within 10 points of expected. Behind: 10 to 25 points short. At risk: more than 25 points short, or past the target date and not achieved.',
  'No data: numeric target set but no current value recorded yet.',
  'Milestone-only goals: on track with no overdue milestones; behind with one; at risk with two or more, or past the target date with milestones open.',
];

export function goalStatus(
  g: Pick<Goal, 'manual_status' | 'target_date' | 'target_value' | 'baseline_value' | 'current_value' | 'start_date'>,
  milestones: Pick<Milestone, 'due_date' | 'completed_at'>[],
  today: ISODate,
): { status: GoalStatus; expected?: number; actual?: number } {
  if (g.manual_status) return { status: g.manual_status };
  if (!g.target_date) return { status: 'not_measurable' };
  const past = today > g.target_date;

  if (g.target_value != null) {
    if (g.current_value == null) return { status: past ? 'at_risk' : 'no_data' };
    const base = g.baseline_value ?? 0;
    const span = g.target_value - base;
    const actual = span === 0 ? 1 : (g.current_value - base) / span;
    const total = Math.max(diffDays(g.target_date, g.start_date), 1);
    const expected = Math.min(Math.max(diffDays(today, g.start_date) / total, 0), 1);
    const pct = { expected: Math.round(expected * 100), actual: Math.round(actual * 100) };
    if (actual >= 1) return { status: 'achieved', ...pct };
    if (past) return { status: 'at_risk', ...pct };
    const gap = expected - actual;
    return { status: gap <= 0.1 ? 'on_track' : gap <= 0.25 ? 'behind' : 'at_risk', ...pct };
  }

  if (milestones.length === 0) return { status: 'not_measurable' };
  const open = milestones.filter((m) => !m.completed_at);
  if (open.length === 0) return { status: 'achieved' };
  if (past) return { status: 'at_risk' };
  const overdue = open.filter((m) => m.due_date < today).length;
  return { status: overdue === 0 ? 'on_track' : overdue === 1 ? 'behind' : 'at_risk' };
}

export function goalsOnTrack(statuses: GoalStatus[]): MetricValue & { notMeasurable: number } {
  const notMeasurable = statuses.filter((s) => s === 'not_measurable' || s === 'no_data').length;
  const counted = statuses.filter((s) => ['on_track', 'behind', 'at_risk', 'achieved', 'completed'].includes(s));
  if (counted.length === 0) return { ...insufficient('No active goal has a target date and a measurable target.'), notMeasurable };
  const good = counted.filter((s) => s === 'on_track' || s === 'achieved' || s === 'completed').length;
  return { ok: true, value: round1((good / counted.length) * 100), n: counted.length, notMeasurable };
}

// Diagnostics --------------------------------------------------------------------------------------

export interface TimeWithoutChange {
  competencyId: string;
  minutes: number;
  bestChange: number;
  comparable: number;
}

/** Competencies with >= 240 training minutes in 30 days but <= 2 points benchmark change. Correlation only. */
export function timeWithoutChange(
  sessions: SessionLite[],
  results: ResultLite[],
  assessmentCompetency: Map<string, string | null>,
  today: ISODate,
): TimeWithoutChange[] {
  const w = lastNDays(today, 30);
  const minutes = minutesBy(sessions, w, 'competency_id');
  const startIso = `${w.start}T00:00:00Z`;
  const inWindow = results.filter((r) => r.taken_at >= startIso);
  const byComp = new Map<string, number[]>();
  for (const [, series] of benchmarkSeries(inWindow)) {
    const comp = assessmentCompetency.get(series[0]!.assessment_id);
    if (!comp || series.length < 2) continue;
    const change = series[series.length - 1]!.score_pct! - series[0]!.score_pct!;
    byComp.set(comp, [...(byComp.get(comp) ?? []), change]);
  }
  const out: TimeWithoutChange[] = [];
  for (const [comp, changes] of byComp) {
    const mins = minutes.get(comp) ?? 0;
    const best = Math.max(...changes);
    if (mins >= 240 && best <= 2) out.push({ competencyId: comp, minutes: mins, bestChange: round1(best), comparable: changes.length });
  }
  return out.sort((a, b) => b.minutes - a.minutes);
}

// Composite -----------------------------------------------------------------------------------------

export type IndexComponent = 'adherence' | 'assessment' | 'retention' | 'goals';

export function developmentIndex(
  components: Record<IndexComponent, MetricValue>,
  weights: Partial<Record<IndexComponent, number>>,
): MetricValue & { used: { key: IndexComponent; value: number; weight: number }[] } {
  const used = (Object.keys(components) as IndexComponent[])
    .map((key) => ({ key, m: components[key], weight: Math.max(weights[key] ?? 0, 0) }))
    .filter((x): x is { key: IndexComponent; m: { ok: true; value: number; n: number }; weight: number } => x.m.ok && x.weight > 0)
    .map((x) => ({ key: x.key, value: x.m.value, weight: x.weight }));
  if (used.length < 2) return { ...insufficient('Needs at least 2 components with enough data and a weight above zero.', used.length), used };
  const totalW = used.reduce((a, u) => a + u.weight, 0);
  const value = used.reduce((a, u) => a + u.value * u.weight, 0) / totalW;
  return { ok: true, value: round1(value), n: used.length, used };
}

/** Mean of the latest benchmark score per assessment (0-100 scale, benchmark only). */
export function latestBenchmarkMean(results: ResultLite[]): MetricValue {
  const latest = new Map<string, ResultLite>();
  for (const r of results) {
    if (r.purpose !== 'benchmark' || r.score_pct == null) continue;
    const cur = latest.get(r.assessment_id);
    if (!cur || r.taken_at > cur.taken_at) latest.set(r.assessment_id, r);
  }
  if (latest.size === 0) return insufficient('No benchmark results yet.');
  const vals = [...latest.values()].map((r) => r.score_pct!);
  return { ok: true, value: round1(vals.reduce((a, b) => a + b, 0) / vals.length), n: vals.length };
}
