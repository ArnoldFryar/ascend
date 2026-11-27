import type { Metadata } from 'next';
import { Badge, Card, CardBody, CardHeader, PageHeader, ProgressBar, StatusBadge } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { loadBase, rows } from '@/lib/data/snapshot';
import { goalStatus, GOAL_STATUS_RULES } from '@/lib/metrics/compute';
import type { Area, Competency, Goal, Milestone } from '@/lib/types';
import { HORIZON_LABELS } from '@/lib/utils';
import { GoalActions, GoalForm, MilestoneList } from './goals-client';

export const metadata: Metadata = { title: 'Development Goals' };

const ORDER = ['vision', 'annual', 'quarterly', 'ninety_day', 'monthly', 'weekly', 'daily'] as const;

export default async function GoalsPage() {
  const { supabase, today } = await loadBase();
  const [goals, milestones, areas, competencies, links, deps] = await Promise.all([
    rows<Goal>(supabase.from('goals').select('*').order('sort_order').order('created_at')),
    rows<Milestone>(supabase.from('milestones').select('*').order('due_date')),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false).order('sort_order')),
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
    rows<{ goal_id: string; competency_id: string }>(supabase.from('goal_competencies').select('goal_id, competency_id')),
    rows<{ goal_id: string; depends_on_id: string }>(supabase.from('goal_dependencies').select('goal_id, depends_on_id')),
  ]);
  const compName = new Map(competencies.map((c) => [c.id, c.name]));
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));
  const areaName = new Map(areas.map((a) => [a.id, a.name]));

  return (
    <>
      <PageHeader title="Development Goals" description="Vision to daily action. Status is computed from targets, dates, and milestones using the rules below." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {ORDER.map((h) => {
            const list = goals.filter((g) => g.horizon === h);
            if (!list.length) return null;
            return (
              <section key={h} aria-labelledby={`h-${h}`}>
                <h2 id={`h-${h}`} className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">{HORIZON_LABELS[h]}</h2>
                <div className="space-y-3">
                  {list.map((g) => {
                    const ms = milestones.filter((m) => m.goal_id === g.id);
                    const st = goalStatus(g, ms, today);
                    const comps = links.filter((l) => l.goal_id === g.id).map((l) => l.competency_id);
                    const dependsOn = deps.filter((d) => d.goal_id === g.id).map((d) => d.depends_on_id);
                    return (
                      <Card key={g.id} id={g.id} className="scroll-mt-20">
                        <CardBody className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium">{g.title}</p>
                              <p className="mt-0.5 text-xs text-text-3">
                                {g.area_id ? areaName.get(g.area_id) : 'No area'} · started {formatDate(g.start_date)}{g.target_date ? ` · due ${formatDate(g.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                                {g.parent_id ? ` · part of "${goalTitle.get(g.parent_id)}"` : ''}
                              </p>
                            </div>
                            {g.horizon !== 'vision' && <StatusBadge status={st.status} />}
                          </div>
                          {g.description && <p className="text-sm text-text-2">{g.description}</p>}
                          {g.success_criteria && <p className="text-sm"><span className="text-text-3">Success: </span>{g.success_criteria}</p>}
                          {g.target_value != null && (
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-xs"><span className="text-text-2">{g.baseline_value ?? 0} → <span className="font-medium text-text">{g.current_value ?? '—'}</span> → {g.target_value} {g.unit}</span>{st.actual != null && <span className="num text-text-3">{st.actual}% done · {st.expected}% expected</span>}</div>
                              {st.actual != null && <ProgressBar value={Math.max(0, st.actual)} label={`${g.title} progress`} tone={st.status === 'at_risk' ? 'risk' : st.status === 'behind' ? 'warn' : 'good'} />}
                            </div>
                          )}
                          {(comps.length > 0 || dependsOn.length > 0) && (
                            <div className="flex flex-wrap gap-1.5">
                              {comps.map((c) => <Badge key={c} tone="accent">{compName.get(c)}</Badge>)}
                              {dependsOn.map((d) => <Badge key={d}>After: {goalTitle.get(d)}</Badge>)}
                            </div>
                          )}
                          {g.horizon !== 'vision' && <MilestoneList goalId={g.id} milestones={ms} today={today} />}
                          <GoalActions goal={g} goals={goals} areas={areas} competencies={competencies} linked={comps} dependsOn={dependsOn} today={today} />
                        </CardBody>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {goals.length === 0 && <p className="text-sm text-text-2">No goals yet. Start with your vision, then work down to 90-day goals.</p>}
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="New goal" description="SMART: specific, measurable target, achievable, relevant, time-bound." />
            <CardBody><GoalForm goals={goals} areas={areas} competencies={competencies} today={today} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="How status is determined" />
            <CardBody><ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-text-2">{GOAL_STATUS_RULES.map((r) => <li key={r}>{r}</li>)}</ul></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
