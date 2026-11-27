import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  adherence, benchmarkChange, benchmarkSeries, competencyGap, delayedRecallRate, developmentIndex, goalStatus,
  goalsOnTrack, improvementVelocity, minutesInvested, plateau, sessionCredit, timeWithoutChange,
} from '@/lib/metrics/compute';
import { metricList } from '@/lib/metrics/definitions';
import type { AssessmentResult, Session } from '@/lib/types';

const today = '2026-11-27';
const s = (date: string, status: Session['status'], extra: Partial<Session> = {}) => ({
  scheduled_date: date, status, planned_minutes: 30, actual_minutes: status === 'completed' ? 30 : status === 'partial' ? 15 : null,
  activity_id: 'a1', area_id: 'area', competency_id: 'c1', ...extra,
});
const win = { start: '2026-11-21', end: today };

describe('adherence', () => {
  it('credits completed 1, partial 0.5, skipped 0, and needs 3 resolved sessions', () => {
    expect(adherence({ sessions: [s('2026-11-25', 'completed'), s('2026-11-26', 'partial')], dayPlans: [], activities: [], today, window: win }).ok).toBe(false);
    const r = adherence({ sessions: [s('2026-11-24', 'completed'), s('2026-11-25', 'partial'), s('2026-11-26', 'skipped'), s('2026-11-23', 'completed')], dayPlans: [], activities: [], today, window: win });
    expect(r).toMatchObject({ ok: true, value: 62.5, n: 4 });
  });

  it('counts past open sessions as missed but leaves today open', () => {
    expect(sessionCredit(s('2026-11-26', 'planned'), today, undefined, false)).toBe(0);
    expect(sessionCredit(s(today, 'planned'), today, undefined, false)).toBeNull();
  });

  it('never penalises recovery and rest days, or non-essentials on minimum viable days', () => {
    expect(sessionCredit(s('2026-11-26', 'skipped'), today, 'recovery', false)).toBeNull();
    expect(sessionCredit(s('2026-11-26', 'skipped'), today, 'rest', true)).toBeNull();
    expect(sessionCredit(s('2026-11-26', 'skipped'), today, 'minimum_viable', false)).toBeNull();
    expect(sessionCredit(s('2026-11-26', 'skipped'), today, 'minimum_viable', true)).toBe(0);
  });

  it('excludes ad hoc and rescheduled sessions', () => {
    expect(sessionCredit(s('2026-11-26', 'completed', { activity_id: null }), today, undefined, false)).toBeNull();
    expect(sessionCredit(s('2026-11-26', 'rescheduled'), today, undefined, false)).toBeNull();
  });
});

describe('minutes invested', () => {
  it('never substitutes planned minutes for missing actuals', () => {
    const r = minutesInvested([s('2026-11-25', 'completed'), s('2026-11-26', 'completed', { actual_minutes: null })], win);
    expect(r).toMatchObject({ ok: true, value: 30 });
    expect(r.ok && r.note).toMatch(/1 completed session/);
  });
});

const res = (id: string, score: number, date: string, purpose: 'benchmark' | 'practice' = 'benchmark', version = 'v1'): Pick<AssessmentResult, 'id' | 'version_id' | 'assessment_id' | 'purpose' | 'score_pct' | 'taken_at'> =>
  ({ id, version_id: version, assessment_id: 'as1', purpose, score_pct: score, taken_at: `${date}T12:00:00Z` });

describe('benchmarks', () => {
  it('keeps practice results out of the series and separates versions', () => {
    const m = benchmarkSeries([res('1', 50, '2026-10-01'), res('2', 90, '2026-10-02', 'practice'), res('3', 60, '2026-10-03', 'benchmark', 'v2')]);
    expect(m.get('v1')!.map((r) => r.id)).toEqual(['1']);
    expect(m.get('v2')!.length).toBe(1);
  });

  it('computes change from the mean of the first two', () => {
    expect(benchmarkChange([res('1', 50, '2026-10-01')]).ok).toBe(false);
    expect(benchmarkChange([res('1', 50, '2026-10-01'), res('2', 54, '2026-10-08'), res('3', 64, '2026-10-15')])).toMatchObject({ ok: true, value: 12 });
  });

  it('computes velocity per 30 days only across 14+ days', () => {
    expect(improvementVelocity([res('1', 50, '2026-10-01'), res('2', 52, '2026-10-03'), res('3', 54, '2026-10-05')]).ok).toBe(false);
    const v = improvementVelocity([res('1', 50, '2026-10-01'), res('2', 55, '2026-10-16'), res('3', 60, '2026-10-31')]);
    expect(v).toMatchObject({ ok: true, value: 10 });
  });

  it('detects a plateau over the last 4 benchmarks spanning 21 days', () => {
    const flat = [res('1', 40, '2026-09-01'), res('2', 61, '2026-10-01'), res('3', 63, '2026-10-10'), res('4', 60, '2026-10-20'), res('5', 64, '2026-10-30')];
    expect(plateau(flat)).toMatchObject({ ok: true, value: true });
    const rising = [res('1', 50, '2026-10-01'), res('2', 56, '2026-10-10'), res('3', 62, '2026-10-20'), res('4', 70, '2026-10-30')];
    expect(plateau(rising)).toMatchObject({ ok: true, value: false });
  });
});

describe('retention', () => {
  it('uses delayed reviews only and requires 20', () => {
    const now = new Date('2026-11-27T12:00:00Z');
    const ev = (grade: number, d: number | null) => ({ grade, days_since_last: d, reviewed_at: '2026-11-20T12:00:00Z' });
    expect(delayedRecallRate(Array.from({ length: 30 }, () => ev(5, 0)), now).ok).toBe(false);
    const r = delayedRecallRate([...Array.from({ length: 15 }, () => ev(4, 2)), ...Array.from({ length: 5 }, () => ev(1, 3))], now);
    expect(r).toMatchObject({ ok: true, value: 75, n: 20 });
  });
});

describe('competency gap', () => {
  it('excludes unassessed competencies instead of treating them as zero', () => {
    const r = competencyGap([{ current_level: null, target_level: 4, archived: false }, { current_level: 2, target_level: 4, archived: false }, { current_level: 5, target_level: 4, archived: false }]);
    expect(r).toMatchObject({ ok: true, value: 2, unassessed: 1 });
    expect(competencyGap([{ current_level: null, target_level: 3, archived: false }]).ok).toBe(false);
  });
});

describe('goal status', () => {
  const g = { manual_status: null, target_date: '2026-12-31', target_value: 100, baseline_value: 0, current_value: 50, start_date: '2026-10-31' };
  it('follows the documented thresholds', () => {
    // 27 of 61 days elapsed = 44% expected; 50% actual
    expect(goalStatus(g, [], today).status).toBe('on_track');
    expect(goalStatus({ ...g, current_value: 30 }, [], today).status).toBe('behind');
    expect(goalStatus({ ...g, current_value: 10 }, [], today).status).toBe('at_risk');
    expect(goalStatus({ ...g, current_value: 100 }, [], today).status).toBe('achieved');
    expect(goalStatus({ ...g, current_value: null }, [], today).status).toBe('no_data');
    expect(goalStatus({ ...g, target_date: null }, [], today).status).toBe('not_measurable');
    expect(goalStatus({ ...g, manual_status: 'paused' }, [], today).status).toBe('paused');
  });
  it('works for lower-is-better targets', () => {
    expect(goalStatus({ ...g, baseline_value: 10, target_value: 4, current_value: 7 }, [], today).status).toBe('on_track');
  });
  it('uses milestones when there is no numeric target', () => {
    const m = (due: string, done = false) => ({ due_date: due, completed_at: done ? '2026-11-01' : null });
    const ms = { ...g, target_value: null };
    expect(goalStatus(ms, [m('2026-12-10')], today).status).toBe('on_track');
    expect(goalStatus(ms, [m('2026-11-20'), m('2026-12-10')], today).status).toBe('behind');
    expect(goalStatus(ms, [m('2026-11-10'), m('2026-11-20')], today).status).toBe('at_risk');
  });
  it('excludes unmeasurable goals from the on-track rate', () => {
    expect(goalsOnTrack(['not_measurable', 'no_data'])).toMatchObject({ ok: false, notMeasurable: 2 });
    expect(goalsOnTrack(['on_track', 'at_risk', 'not_measurable'])).toMatchObject({ ok: true, value: 50, notMeasurable: 1 });
  });
});

describe('time without measured change', () => {
  it('flags heavy training with flat comparable benchmarks, only with 2+ comparable results', () => {
    const sessions = Array.from({ length: 10 }, (_, i) => s(`2026-11-${String(10 + i).padStart(2, '0')}`, 'completed', { actual_minutes: 30 }));
    const results = [res('1', 60, '2026-11-05'), res('2', 61, '2026-11-25')];
    const flagged = timeWithoutChange(sessions, results, new Map([['as1', 'c1']]), today);
    expect(flagged).toEqual([{ competencyId: 'c1', minutes: 300, bestChange: 1, comparable: 1 }]);
    expect(timeWithoutChange(sessions, [res('1', 60, '2026-11-05')], new Map([['as1', 'c1']]), today)).toEqual([]);
  });
});

describe('development index', () => {
  it('renormalises over available components and refuses with fewer than 2', () => {
    const ok = (value: number) => ({ ok: true as const, value, n: 5 });
    const no = { ok: false as const, reason: 'x', n: 0 };
    expect(developmentIndex({ adherence: ok(80), assessment: no, retention: no, goals: no }, { adherence: 1, assessment: 1, retention: 1, goals: 1 }).ok).toBe(false);
    const r = developmentIndex({ adherence: ok(80), assessment: ok(60), retention: no, goals: ok(50) }, { adherence: 2, assessment: 1, retention: 1, goals: 0 });
    expect(r).toMatchObject({ ok: true, value: 73.3, n: 2 });
  });
});

describe('metric registry', () => {
  it('matches the generated seed migration', () => {
    const sql = readFileSync('supabase/migrations/20261127000005_seed_reference.sql', 'utf8');
    for (const m of metricList()) expect(sql).toContain(`'${m.key}'`);
    expect(sql.match(/\(null, '[a-z_.]+', /g)!.length).toBeGreaterThanOrEqual(metricList().length);
  });
  it('documents every metric', () => {
    for (const m of metricList()) {
      expect(m.methodology.length).toBeGreaterThan(40);
      expect(m.minimumData.length).toBeGreaterThan(3);
    }
  });
});
