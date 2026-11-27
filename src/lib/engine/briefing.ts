/**
 * Rules-based performance briefing. Always available, with or without AI.
 * Each statement cites the records it is based on and claims nothing the data doesn't show.
 */
import { diffDays, type ISODate } from '../dates';
import type { GoalStatus, MetricValue, TimeWithoutChange } from '../metrics/compute';
import type { CitedRecord, Competency, CorrectiveAction, Goal, Milestone } from '../types';

export interface Insight {
  id: string;
  severity: 'positive' | 'info' | 'attention' | 'risk';
  title: string;
  detail: string;
  citations: CitedRecord[];
  action?: { label: string; href: string };
}

export interface BriefingInput {
  today: ISODate;
  adherence7: MetricValue;
  adherence28: MetricValue;
  competencies: Competency[];
  goals: Goal[];
  goalStatuses: Map<string, { status: GoalStatus }>;
  milestones: Milestone[];
  actions: CorrectiveAction[];
  stalled: TimeWithoutChange[];
  plateaus: { versionId: string; assessmentId: string; name: string; note?: string }[];
  hasBenchmarks: boolean;
}

export function buildBriefing(i: BriefingInput): Insight[] {
  const out: Insight[] = [];
  const compName = new Map(i.competencies.map((c) => [c.id, c.name]));

  // Execution
  if (i.adherence7.ok) {
    const v = i.adherence7.value;
    const trend = i.adherence28.ok ? ` (28-day: ${i.adherence28.value}%)` : '';
    out.push({
      id: 'adherence',
      severity: v >= 85 ? 'positive' : v >= 60 ? 'info' : 'attention',
      title: v >= 85 ? `Training adherence is strong at ${v}%` : v >= 60 ? `Training adherence is ${v}%` : `Training adherence is below plan at ${v}%`,
      detail: `${i.adherence7.n} planned sessions resolved in the last 7 days${trend}. ${v < 60 ? 'Consider a smaller plan or minimum viable days rather than a longer one.' : ''}`.trim(),
      citations: [],
      action: { label: 'Open Today', href: '/today' },
    });
  } else {
    out.push({ id: 'adherence', severity: 'info', title: 'Adherence: insufficient data', detail: i.adherence7.reason, citations: [] });
  }

  // Measured improvement
  for (const p of i.plateaus) {
    out.push({
      id: `plateau-${p.versionId}`,
      severity: 'attention',
      title: `${p.name}: little change across the last 4 benchmarks`,
      detail: `${p.note ?? ''} The scores show a plateau; they do not show why. Review your practice method for this skill before adding more volume.`.trim(),
      citations: [{ table: 'assessments', id: p.assessmentId, label: p.name }],
      action: { label: 'Start a review', href: '/improvement' },
    });
  }
  for (const s of i.stalled) {
    const name = compName.get(s.competencyId) ?? 'A competency';
    out.push({
      id: `stalled-${s.competencyId}`,
      severity: 'attention',
      title: `${name}: ${Math.round(s.minutes / 60)} h trained in 30 days, benchmark change ${s.bestChange >= 0 ? '+' : ''}${s.bestChange} pts`,
      detail: 'Time invested has not coincided with measured change. This is a correlation, not proof the training is ineffective; the benchmark may lag or measure something else.',
      citations: [{ table: 'competencies', id: s.competencyId, label: name }],
      action: { label: 'Open competency', href: `/competencies/${s.competencyId}` },
    });
  }
  if (!i.hasBenchmarks) {
    out.push({
      id: 'no-benchmarks', severity: 'info', title: 'No benchmark results yet',
      detail: 'Improvement cannot be measured until a baseline benchmark exists. Activity is being tracked; capability is not yet.',
      citations: [], action: { label: 'Assessment Center', href: '/assessments' },
    });
  }

  // Competencies needing assessment
  const unassessedHigh = i.competencies.filter((c) => c.current_level == null && (c.priority === 'high' || c.priority === 'critical'));
  if (unassessedHigh.length) {
    out.push({
      id: 'baseline-needed', severity: 'info',
      title: `${unassessedHigh.length} high-priority competenc${unassessedHigh.length === 1 ? 'y has' : 'ies have'} no baseline`,
      detail: 'Levels stay unassessed until evidence meets defined criteria.',
      citations: unassessedHigh.slice(0, 5).map((c) => ({ table: 'competencies', id: c.id, label: c.name })),
      action: { label: 'Competency Matrix', href: '/competencies' },
    });
  }
  const overdue = i.competencies.filter((c) => c.next_assessment_due && c.next_assessment_due < i.today);
  if (overdue.length) {
    out.push({
      id: 'reassess', severity: 'attention', title: `${overdue.length} competency reassessment${overdue.length === 1 ? ' is' : 's are'} overdue`,
      detail: overdue.slice(0, 3).map((c) => `${c.name} (due ${c.next_assessment_due})`).join(', '),
      citations: overdue.slice(0, 5).map((c) => ({ table: 'competencies', id: c.id, label: c.name })),
    });
  }

  // Goals
  const atRisk = i.goals.filter((g) => i.goalStatuses.get(g.id)?.status === 'at_risk');
  if (atRisk.length) {
    out.push({
      id: 'goals-at-risk', severity: 'risk', title: `${atRisk.length} goal${atRisk.length === 1 ? ' is' : 's are'} at risk`,
      detail: atRisk.slice(0, 3).map((g) => g.title).join('; '),
      citations: atRisk.slice(0, 5).map((g) => ({ table: 'goals', id: g.id, label: g.title })),
      action: { label: 'Goals', href: '/goals' },
    });
  }
  const soon = i.milestones.filter((m) => !m.completed_at && m.due_date >= i.today && diffDays(m.due_date, i.today) <= 7);
  if (soon.length) {
    out.push({
      id: 'milestones', severity: 'info', title: `${soon.length} milestone${soon.length === 1 ? '' : 's'} due within 7 days`,
      detail: soon.slice(0, 3).map((m) => `${m.title} (${m.due_date})`).join(', '),
      citations: soon.slice(0, 5).map((m) => ({ table: 'milestones', id: m.id, label: m.title })),
    });
  }

  // Corrective actions
  const lateActions = i.actions.filter((a) => (a.status === 'open' || a.status === 'in_progress') && a.due_date && a.due_date < i.today);
  if (lateActions.length) {
    out.push({
      id: 'actions-late', severity: 'attention', title: `${lateActions.length} corrective action${lateActions.length === 1 ? ' is' : 's are'} past due`,
      detail: lateActions.slice(0, 3).map((a) => a.action).join('; '),
      citations: lateActions.slice(0, 5).map((a) => ({ table: 'corrective_actions', id: a.id, label: a.action })),
      action: { label: 'Continuous Improvement', href: '/improvement' },
    });
  }
  const unverified = i.actions.filter((a) => a.status === 'done');
  if (unverified.length) {
    out.push({
      id: 'actions-verify', severity: 'info', title: `${unverified.length} completed action${unverified.length === 1 ? ' needs' : 's need'} an effectiveness check`,
      detail: 'Completed is not the same as effective. Check each against its verification criteria.',
      citations: unverified.slice(0, 5).map((a) => ({ table: 'corrective_actions', id: a.id, label: a.action })),
    });
  }

  const rank = { risk: 0, attention: 1, info: 2, positive: 3 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Persistent gap detection for Continuous Improvement: suggests a review, never a cause. */
export function suggestReviews(i: Pick<BriefingInput, 'plateaus' | 'stalled' | 'adherence28'>): string[] {
  const out: string[] = [];
  for (const p of i.plateaus) out.push(`${p.name} has plateaued across 4 benchmarks. Consider a PDCA cycle or Five Whys review.`);
  if (i.stalled.length) out.push(`${i.stalled.length} competenc${i.stalled.length === 1 ? 'y shows' : 'ies show'} substantial time with no measured change.`);
  if (i.adherence28.ok && i.adherence28.value < 60) out.push(`28-day adherence is ${i.adherence28.value}%. A review of plan size and scheduling may help.`);
  return out;
}
