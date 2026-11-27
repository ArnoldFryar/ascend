/**
 * Adaptive training engine (rules). Ranks today's sessions by need, importance, urgency, and weekly
 * deficit, then fits them into a realistic time budget. Every inclusion and exclusion has a reason.
 * The AI coach may suggest changes on top of this, but this engine works without it.
 */
import { diffDays, type ISODate } from '../dates';
import type { Activity, Competency, DayPlan, Goal, Milestone, Priority, Session } from '../types';

export const WEIGHTS = { need: 0.35, importance: 0.25, urgency: 0.2, deficit: 0.2 } as const;

const PRIORITY_SCORE: Record<Priority, number> = { low: 0.25, medium: 0.5, high: 0.75, critical: 1 };

export interface RecommendInput {
  today: ISODate;
  sessions: Session[];               // today's sessions
  weekSessions: Session[];           // this week's sessions (for weekly targets)
  activities: Activity[];
  competencies: Competency[];
  goals: Goal[];
  milestones: Milestone[];
  dayPlan: Pick<DayPlan, 'mode' | 'energy' | 'available_minutes'> | null;
  defaultMinutes: number;
  loadRatio: number | null;          // recent / habitual daily minutes
}

export interface RecommendedItem {
  sessionId: string;
  title: string;
  minutes: number;
  score: number;
  included: boolean;
  essential: boolean;
  reasons: string[];
  excludedReason?: string;
}

export interface Recommendation {
  budget: number;
  used: number;
  budgetNotes: string[];
  items: RecommendedItem[];
  done: { sessionId: string; title: string; minutes: number }[];
}

const RECOVERY_KINDS = new Set<Activity['kind']>(['review', 'reading', 'reflection']);

export function recommendDay(input: RecommendInput): Recommendation {
  const acts = new Map(input.activities.map((a) => [a.id, a]));
  const comps = new Map(input.competencies.map((c) => [c.id, c]));
  const goals = new Map(input.goals.map((g) => [g.id, g]));
  const mode = input.dayPlan?.mode ?? 'standard';
  const notes: string[] = [];

  let budget = input.dayPlan?.available_minutes ?? input.defaultMinutes;
  notes.push(input.dayPlan?.available_minutes != null ? `${budget} min available (your check-in).` : `${budget} min default daily budget (set in onboarding).`);
  if (mode === 'recovery') { budget = Math.min(budget, 30); notes.push('Recovery day: light review, reading, or reflection only, up to 30 min.'); }
  if (mode === 'rest') { budget = 0; notes.push('Rest day by choice. Nothing is scheduled and adherence is not affected.'); }
  if (mode === 'standard' && input.dayPlan?.energy != null && input.dayPlan.energy <= 2) {
    budget = Math.round(budget * 0.75);
    notes.push(`Energy reported as ${input.dayPlan.energy}/5: budget reduced 25%.`);
  }
  if (mode === 'standard' && input.loadRatio != null && input.loadRatio >= 1.5) {
    budget = Math.round(budget * 0.8);
    notes.push(`Last 3 days ran ${input.loadRatio}x your usual daily training time: budget reduced 20%.`);
  }

  const done: Recommendation['done'] = [];
  const candidates: RecommendedItem[] = [];

  for (const s of input.sessions) {
    if (s.status === 'rescheduled') continue;
    if (s.status === 'completed' || s.status === 'partial') {
      done.push({ sessionId: s.id, title: s.title, minutes: s.actual_minutes ?? s.planned_minutes ?? 0 });
      continue;
    }
    if (s.status === 'skipped' || s.status === 'missed') continue;

    const a = s.activity_id ? acts.get(s.activity_id) : undefined;
    const essential = a?.is_essential ?? false;
    const reasons: string[] = [];

    // Need: distance from target on the linked competency.
    let need = 0.3;
    const comp = (s.competency_id && comps.get(s.competency_id)) || (a?.competency_id && comps.get(a.competency_id)) || undefined;
    if (comp) {
      if (comp.current_level == null) { need = 0.5; reasons.push(`${comp.name} has not been assessed yet.`); }
      else {
        const gap = Math.max(comp.target_level - comp.current_level, 0);
        need = gap / 4;
        reasons.push(gap > 0 ? `${comp.name}: level ${comp.current_level}, target ${comp.target_level}.` : `${comp.name} is at target; maintenance.`);
      }
    }

    const priority = a?.priority ?? 'medium';
    const importance = PRIORITY_SCORE[priority];
    if (priority === 'high' || priority === 'critical') reasons.push(`${priority[0]!.toUpperCase()}${priority.slice(1)} priority.`);

    // Urgency: linked goal's nearest open milestone or target date.
    let urgency = 0;
    const goal = a?.goal_id ? goals.get(a.goal_id) : undefined;
    if (goal) {
      const dates = input.milestones.filter((m) => m.goal_id === goal.id && !m.completed_at).map((m) => m.due_date);
      if (goal.target_date) dates.push(goal.target_date);
      const next = dates.filter((d) => d >= input.today).sort()[0];
      if (next) {
        const days = diffDays(next, input.today);
        if (days <= 14) { urgency = 1 - days / 14; reasons.push(`Supports "${goal.title}", next checkpoint in ${days} day${days === 1 ? '' : 's'}.`); }
      }
    }

    // Deficit: behind this activity's weekly target.
    let deficit = 0;
    if (a?.weekly_target_sessions) {
      const doneWeek = input.weekSessions.filter((w) => w.activity_id === a.id && (w.status === 'completed' || w.status === 'partial')).length;
      deficit = Math.max(a.weekly_target_sessions - doneWeek, 0) / a.weekly_target_sessions;
      if (deficit > 0) reasons.push(`${doneWeek} of ${a.weekly_target_sessions} sessions done this week.`);
    }

    const score = WEIGHTS.need * need + WEIGHTS.importance * importance + WEIGHTS.urgency * urgency + WEIGHTS.deficit * deficit;
    const minutes = mode === 'minimum_viable' && essential ? (a?.minimum_minutes ?? s.planned_minutes ?? 15) : (s.planned_minutes ?? a?.planned_minutes ?? 15);
    if (essential) reasons.unshift('Essential (kept on minimum viable days).');
    candidates.push({ sessionId: s.id, title: s.title, minutes, score: Math.round(score * 100) / 100, included: false, essential, reasons });

    const item = candidates[candidates.length - 1]!;
    if (mode === 'rest') item.excludedReason = 'Rest day.';
    else if (mode === 'minimum_viable' && !essential) item.excludedReason = 'Not essential; deferred on a minimum viable day.';
    else if (mode === 'recovery' && !(a && RECOVERY_KINDS.has(a.kind))) item.excludedReason = 'Not a recovery-day activity.';
  }

  candidates.sort((x, y) => Number(y.essential) - Number(x.essential) || y.score - x.score);
  let used = done.reduce((a, d) => a + d.minutes, 0);
  for (const c of candidates) {
    if (c.excludedReason) continue;
    if (used + c.minutes <= budget) { c.included = true; used += c.minutes; }
    else c.excludedReason = `Doesn't fit the remaining ${Math.max(budget - used, 0)} min.`;
  }
  if (used >= budget && candidates.some((c) => c.excludedReason?.startsWith("Doesn't fit"))) {
    notes.push('Some sessions were left out to keep today realistic. Move them with Reschedule if they matter this week.');
  }

  return { budget, used, budgetNotes: notes, items: candidates, done };
}
