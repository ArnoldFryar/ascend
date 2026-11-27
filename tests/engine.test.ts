import { describe, expect, it } from 'vitest';
import { recommendDay } from '@/lib/engine/recommend';
import { buildBriefing } from '@/lib/engine/briefing';
import { isDueOn } from '@/lib/engine/schedule';
import { planVerbalEdgeImport, VerbalEdgeFormatError } from '@/lib/integrations/verbal-edge';
import { briefingSchema, extractJson, planAdjustmentSchema, validateCitations } from '@/lib/ai/schemas';
import type { Activity, Competency, Session } from '@/lib/types';

const today = '2026-11-27'; // Friday

const act = (id: string, over: Partial<Activity> = {}): Activity => ({
  id, plan_id: null, area_id: null, competency_id: null, goal_id: null, depends_on_activity_id: null, title: id, description: null,
  kind: 'practice', recurrence: 'daily', recurrence_days: [], one_time_date: null, planned_minutes: 30, priority: 'medium',
  is_essential: false, minimum_minutes: null, preferred_start: null, window_start: null, window_end: null,
  weekly_target_sessions: null, active: true, sort_order: 0, ...over,
});
const sess = (id: string, activity: string, over: Partial<Session> = {}): Session => ({
  id, activity_id: activity, area_id: null, competency_id: null, title: activity, scheduled_date: today, scheduled_start: null,
  sort_order: 0, planned_minutes: 30, actual_minutes: null, status: 'planned', started_at: null, completed_at: null, quality: null,
  difficulty: null, focus: null, notes: null, evidence_url: null, rescheduled_to: null, source: 'manual', ...over,
});
const comp = (id: string, current: number | null, target: number): Competency => ({
  id, area_id: null, parent_id: null, framework_id: null, name: id, description: null, required_skills: [], current_level: current,
  target_level: target, priority: 'medium', last_assessed_at: null, next_assessment_due: null, assessment_interval_days: 30, archived: false,
});

describe('schedule', () => {
  it('handles each recurrence type', () => {
    expect(isDueOn(act('a', { recurrence: 'weekdays' }), today)).toBe(true);
    expect(isDueOn(act('a', { recurrence: 'weekdays' }), '2026-11-28')).toBe(false);
    expect(isDueOn(act('a', { recurrence: 'weekly', recurrence_days: [5] }), today)).toBe(true);
    expect(isDueOn(act('a', { recurrence: 'once', one_time_date: today }), today)).toBe(true);
    expect(isDueOn(act('a', { active: false }), today)).toBe(false);
  });
});

describe('recommendation engine', () => {
  const base = { today, weekSessions: [], goals: [], milestones: [], defaultMinutes: 60, loadRatio: null };

  it('ranks larger competency gaps first and fits the budget with reasons', () => {
    const r = recommendDay({
      ...base,
      activities: [act('speak', { competency_id: 'c1' }), act('read', { competency_id: 'c2' }), act('code', { competency_id: 'c3' })],
      sessions: [sess('s1', 'speak'), sess('s2', 'read'), sess('s3', 'code')],
      competencies: [comp('c1', 1, 5), comp('c2', 4, 4), comp('c3', null, 3)],
      dayPlan: null,
    });
    expect(r.budget).toBe(60);
    expect(r.items.filter((i) => i.included).map((i) => i.sessionId)).toEqual(['s1', 's3']);
    expect(r.items.find((i) => i.sessionId === 's2')!.excludedReason).toMatch(/fit/);
    expect(r.items[0]!.reasons.join(' ')).toMatch(/level 1, target 5/);
  });

  it('keeps only essentials at their minimum on a minimum viable day', () => {
    const r = recommendDay({
      ...base, competencies: [],
      activities: [act('core', { is_essential: true, minimum_minutes: 10 }), act('extra')],
      sessions: [sess('s1', 'core'), sess('s2', 'extra')],
      dayPlan: { mode: 'minimum_viable', energy: 2, available_minutes: 20 },
    });
    expect(r.items.find((i) => i.sessionId === 's1')).toMatchObject({ included: true, minutes: 10 });
    expect(r.items.find((i) => i.sessionId === 's2')!.excludedReason).toMatch(/minimum viable/);
  });

  it('schedules nothing on a rest day and reduces the budget for low energy and high load', () => {
    expect(recommendDay({ ...base, competencies: [], activities: [act('a')], sessions: [sess('s', 'a')], dayPlan: { mode: 'rest', energy: null, available_minutes: null } }).items.every((i) => !i.included)).toBe(true);
    const r = recommendDay({ ...base, loadRatio: 1.6, competencies: [], activities: [], sessions: [], dayPlan: { mode: 'standard', energy: 2, available_minutes: 100 } });
    expect(r.budget).toBe(60);
    expect(r.budgetNotes.join(' ')).toMatch(/Energy.*Last 3 days/s);
  });

  it('counts completed work against the budget', () => {
    const r = recommendDay({ ...base, competencies: [], activities: [act('a'), act('b')], sessions: [sess('s1', 'a', { status: 'completed', actual_minutes: 45 }), sess('s2', 'b')], dayPlan: null });
    expect(r.used).toBe(45);
    expect(r.items[0]!.included).toBe(false);
  });
});

describe('briefing', () => {
  it('reports insufficient data honestly and cites records', () => {
    const insights = buildBriefing({
      today, adherence7: { ok: false, reason: 'Fewer than 3', n: 1 }, adherence28: { ok: false, reason: 'x', n: 1 },
      competencies: [{ ...comp('c1', null, 4), priority: 'high' }], goals: [], goalStatuses: new Map(), milestones: [], actions: [],
      stalled: [], plateaus: [{ versionId: 'v1', assessmentId: 'a1', name: 'Impromptu', note: 'Range 3 pts.' }], hasBenchmarks: true,
    });
    expect(insights.find((i) => i.id === 'adherence')!.title).toMatch(/insufficient/);
    const p = insights.find((i) => i.id === 'plateau-v1')!;
    expect(p.detail).toMatch(/do not show why/);
    expect(p.citations[0]).toMatchObject({ table: 'assessments', id: 'a1' });
    expect(insights.find((i) => i.id === 'baseline-needed')!.citations[0]!.id).toBe('c1');
  });
});

describe('Verbal Edge import plan', () => {
  const backup = {
    version: 3, rev: 9, createdAt: 1, name: 'A', path: 'executive', xp: 120, settings: { saveResponses: true },
    attempts: [
      { challengeId: 'dr-shipment', mode: 'drill', tier: 1, score: 64, at: Date.parse('2026-11-20T14:00:00Z'), retry: false, xp: 10, scored: true, input: 'voice', rubric: 'r3', shown: ['lead'], response: 'secret words' },
      { challengeId: 'dr-shipment', mode: 'drill', tier: 1, score: 78, at: Date.parse('2026-11-20T14:05:00Z'), retry: true, xp: 15, scored: true, input: 'voice', rubric: 'r3', fixed: 'evidence' },
      { challengeId: 'dr-priority', mode: 'drill', tier: 2, score: 0, at: Date.parse('2026-11-21T02:00:00Z'), retry: false, xp: 0, scored: false, input: 'voice', rubric: 'r3' },
      { challengeId: 'bad', mode: 'nope', tier: 9, score: 1, at: 5 },
    ],
  };

  it('maps scored attempts to versioned practice results and days to sessions', () => {
    const plan = planVerbalEdgeImport(JSON.stringify(backup), 'America/New_York');
    expect(plan.stats).toEqual({ seen: 4, rejected: 1, unscored: 1, responsesDropped: 1 });
    expect(plan.assessments).toHaveLength(1);
    expect(plan.assessments[0]!.versions.map((v) => v.key)).toEqual(['[ve:r3:t1]']);
    expect(plan.results.map((r) => r.externalId)).toEqual([`dr-shipment:${backup.attempts[0]!.at}`, `dr-shipment:${backup.attempts[1]!.at}`]);
    expect(JSON.stringify(plan.results)).not.toContain('secret words');
    // 02:00Z on the 21st is the evening of the 20th in New York
    expect(plan.sessions).toEqual([{ date: '2026-11-20', externalId: 'day:2026-11-20', attempts: 3 }]);
  });

  it('rejects files that are not Verbal Edge backups', () => {
    expect(() => planVerbalEdgeImport('{"hello":1}', 'UTC')).toThrow(VerbalEdgeFormatError);
    expect(() => planVerbalEdgeImport('not json', 'UTC')).toThrow(/valid JSON/);
  });
});

describe('AI output validation', () => {
  const id = '3f1c2a7e-8b4d-4c3a-9f2e-1a2b3c4d5e6f';
  it('extracts fenced JSON and validates briefing shape', () => {
    const out = extractJson('```json\n{"summary":"Adherence strong this week.","insights":[{"title":"Strong week","detail":"9 of 10 done","severity":"positive","citations":[]}]}\n```');
    expect(briefingSchema.parse(out).reflection_questions).toEqual([]);
  });
  it('rejects plan changes without required fields or citations', () => {
    expect(planAdjustmentSchema.safeParse({ summary: 'Change the plan now.', changes: [{ type: 'reduce_minutes', rationale: 'Too much time on reading', citations: [{ table: 'training_activities', id }] }] }).success).toBe(false);
    expect(planAdjustmentSchema.safeParse({ summary: 'Change the plan now.', changes: [{ type: 'pause_activity', activity_id: id, rationale: 'No measured change in 30 days', citations: [] }] }).success).toBe(false);
  });
  it('flags citations to unknown or mislabelled records', () => {
    const known = new Map([[id, { table: 'competencies', label: 'Speaking' }]]);
    expect(validateCitations([{ table: 'competencies', id }], known)).toEqual([]);
    expect(validateCitations([{ table: 'goals', id }], known)[0]).toMatch(/is a competencies/);
    expect(validateCitations([{ table: 'goals', id: '00000000-0000-4000-8000-000000000000' }], known)[0]).toMatch(/Unknown/);
  });
});

import { computeScore } from '@/lib/scoring';
import type { Rubric } from '@/lib/types';

describe('assessment scoring', () => {
  const rub = (id: string, weight: number, max: number): Rubric => ({ id, version_id: 'v', criterion: id, description: null, weight, max_points: max, sort_order: 0 });
  it('weights rubric criteria and requires every criterion', () => {
    const r = [rub('a', 2, 4), rub('b', 1, 4)];
    expect(computeScore('rubric', undefined, null, r, new Map([['a', 4], ['b', 2]]))).toEqual({ score: 83.3, raw: 6 });
    expect(computeScore('rubric', undefined, null, r, new Map([['a', 4]])).error).toMatch(/every/);
  });
  it('converts points and keeps raw-value methods out of percent', () => {
    expect(computeScore('points', 18, 20, [], new Map()).score).toBe(90);
    expect(computeScore('points', 25, 20, [], new Map()).error).toBeTruthy();
    expect(computeScore('raw_lower_better', 4.2, null, [], new Map())).toEqual({ score: null, raw: 4.2 });
  });
});
