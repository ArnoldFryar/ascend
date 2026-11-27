import 'server-only';
import type { Snapshot } from '../data/snapshot';
import type { MetricValue } from '../metrics/compute';

/**
 * Builds the compact, record-referenced context sent to the AI provider.
 * Free-text fields (notes, feedback, vision, reflections) are included only when the user has
 * allowed sensitive data. Recordings and transcripts are never included here.
 */
export function buildContext(s: Snapshot) {
  const allowText = s.prefs.ai_allow_sensitive;
  const known = new Map<string, { table: string; label: string }>();
  const reg = (table: string, id: string, label: string) => { known.set(id, { table, label }); return id; };
  const mv = (m: MetricValue) => (m.ok ? { value: m.value, n: m.n } : { insufficient: m.reason });
  const areaName = new Map(s.areas.map((a) => [a.id, a.name]));

  const ctx = {
    today: s.today,
    vision: allowText ? s.profile.vision : undefined,
    daily_minutes_budget: s.profile.daily_minutes,
    metrics: {
      adherence_7d_pct: mv(s.metrics.adherence7),
      adherence_28d_pct: mv(s.metrics.adherence28),
      minutes_7d: mv(s.metrics.minutes7),
      training_days_7d: mv(s.metrics.frequency7),
      planned_vs_actual_7d_pct: mv(s.metrics.plannedVsActual7),
      benchmarks_30d: s.metrics.assessmentFrequency30,
      competency_gap_levels: mv(s.metrics.gap),
      unassessed_competencies: s.metrics.gap.unassessed,
      delayed_recall_pct: mv(s.metrics.recall),
      goals_on_track_pct: mv(s.metrics.goalsOnTrack),
    },
    competencies: s.competencies.map((c) => ({
      id: reg('competencies', c.id, c.name), name: c.name, area: c.area_id ? areaName.get(c.area_id) : null,
      current_level: c.current_level ?? 'unassessed', target_level: c.target_level, priority: c.priority,
      next_assessment_due: c.next_assessment_due,
      minutes_28d: s.minutesByCompetency28.get(c.id) ?? 0,
    })),
    activities: s.activities.filter((a) => a.active).map((a) => ({
      id: reg('training_activities', a.id, a.title), title: a.title, kind: a.kind, minutes: a.planned_minutes,
      recurrence: a.recurrence, days: a.recurrence_days, competency_id: a.competency_id, essential: a.is_essential, priority: a.priority,
    })),
    assessments: s.versionStats.map((v) => ({
      assessment_id: reg('assessments', v.assessment.id, v.assessment.name), name: v.assessment.name, version: v.version.version,
      difficulty: v.version.difficulty, competency_id: v.assessment.competency_id,
      benchmarks: v.benchmarks, practice_results: v.practice,
      change_pts: mv(v.change), velocity_pts_per_30d: mv(v.velocity),
      plateau: v.plateau.ok ? v.plateau.value : `insufficient: ${v.plateau.reason}`,
    })),
    recent_benchmarks: s.results.filter((r) => r.purpose === 'benchmark').slice(-15).map((r) => ({
      id: reg('assessment_results', r.id, `Result ${r.taken_at.slice(0, 10)}`), assessment_id: r.assessment_id, score_pct: r.score_pct,
      taken_at: r.taken_at.slice(0, 10), evaluator: r.evaluator, confidence: r.confidence,
      feedback: allowText ? r.feedback : undefined,
    })),
    goals: s.goals.filter((g) => !g.manual_status).map((g) => ({
      id: reg('goals', g.id, g.title), title: g.title, horizon: g.horizon, target_date: g.target_date,
      status: s.goalStatuses.get(g.id)?.status,
    })),
    time_without_measured_change: s.stalled,
    open_corrective_actions: s.actions.map((a) => ({
      id: reg('corrective_actions', a.id, a.action), gap: allowText ? a.performance_gap : '[hidden]', status: a.status, due: a.due_date,
    })),
  };

  const manifest = {
    sensitive_text_included: allowText,
    recordings_included: false,
    record_counts: { competencies: ctx.competencies.length, activities: ctx.activities.length, assessments: ctx.assessments.length, benchmarks: ctx.recent_benchmarks.length, goals: ctx.goals.length },
  };
  return { ctx, known, manifest };
}
