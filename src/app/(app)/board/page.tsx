import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from '@/components/ui';
import { addDays, dateRange, DOW_SHORT, dayOfWeek, formatDate, weekStart } from '@/lib/dates';
import { ensureSessions, loadBase, rows } from '@/lib/data/snapshot';
import { describeRecurrence } from '@/lib/engine/schedule';
import { sessionCredit } from '@/lib/metrics/compute';
import type { Activity, Area, Competency, DayPlan, Goal, Session } from '@/lib/types';
import { cn, minutesLabel } from '@/lib/utils';
import { ActivityEditor, PrintButton } from './board-client';
import { ConsistencyHeatmap } from '@/components/charts/heatmap';

export const metadata: Metadata = { title: 'Training Board' };

const VIEWS = [['week', 'Week'], ['kanban', 'Kanban'], ['month', 'Month'], ['quarter', 'Quarter'], ['plan', 'Standard work']] as const;

const CELL: Record<string, { sym: string; cls: string; label: string }> = {
  completed: { sym: '●', cls: 'text-good', label: 'Completed' },
  partial: { sym: '◐', cls: 'text-warn', label: 'Partial' },
  skipped: { sym: '–', cls: 'text-text-3', label: 'Skipped' },
  missed: { sym: '✕', cls: 'text-risk', label: 'Missed' },
  rescheduled: { sym: '→', cls: 'text-text-3', label: 'Moved' },
  planned: { sym: '○', cls: 'text-text-2', label: 'Planned' },
  in_progress: { sym: '◔', cls: 'text-accent', label: 'In progress' },
};

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ view?: string; week?: string }> }) {
  const { view = 'week', week } = await searchParams;
  const base = await loadBase();
  await ensureSessions(base);
  const { supabase, today, prefs } = base;
  const ws = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? weekStart(week, prefs.week_starts_on) : weekStart(today, prefs.week_starts_on);
  const days = dateRange(ws, addDays(ws, 6));
  const rangeStart = view === 'quarter' ? addDays(today, -90) : view === 'month' ? addDays(today, -34) : ws;
  const rangeEnd = view === 'quarter' || view === 'month' ? today : addDays(ws, 6);

  const [activities, sessions, dayPlans, areas, competencies, goals] = await Promise.all([
    rows<Activity>(supabase.from('training_activities').select('*').order('sort_order')),
    rows<Session>(supabase.from('training_sessions').select('*').gte('scheduled_date', rangeStart).lte('scheduled_date', rangeEnd)),
    rows<DayPlan>(supabase.from('day_plans').select('*').gte('date', rangeStart).lte('date', rangeEnd)),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false).order('sort_order')),
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
    rows<Goal>(supabase.from('goals').select('*').is('manual_status', null)),
  ]);
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const modeOf = new Map(dayPlans.map((d) => [d.date, d.mode]));
  const effective = (s: Session) => (s.status === 'planned' && s.scheduled_date < today ? 'missed' : s.status);

  return (
    <>
      <PageHeader title="Training Board" description="Visual management: what was planned, what happened, and where training is being missed."
        actions={<><PrintButton /><LinkButton href="/board?view=plan#new" size="sm">Add activity</LinkButton></>} />
      <nav aria-label="Board view" className="no-print mb-5 flex gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1 text-sm">
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={`/board?view=${v}`} aria-current={view === v ? 'page' : undefined}
            className={cn('whitespace-nowrap rounded-md px-3 py-1.5', view === v ? 'bg-surface font-medium shadow-sm' : 'text-text-2 hover:text-text')}>{label}</Link>
        ))}
      </nav>

      {view === 'week' && (
        <Card>
          <CardHeader title={`Week of ${formatDate(ws, { month: 'long', day: 'numeric', year: 'numeric' })}`}
            description="● done  ◐ partial  ○ planned  ✕ missed  – skipped  → moved. Shaded days are recovery or rest."
            action={<div className="no-print flex gap-1"><LinkButton size="sm" variant="ghost" href={`/board?view=week&week=${addDays(ws, -7)}`}>Previous</LinkButton><LinkButton size="sm" variant="ghost" href={`/board?view=week&week=${addDays(ws, 7)}`}>Next</LinkButton></div>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-text-3">
                  <th scope="col" className="px-5 py-2 text-left font-medium">Activity</th>
                  {days.map((d) => (
                    <th key={d} scope="col" className={cn('w-16 px-1 py-2 text-center font-medium', d === today && 'text-accent', ['recovery', 'rest'].includes(modeOf.get(d) ?? '') && 'bg-surface-2')}>
                      {DOW_SHORT[dayOfWeek(d)]}<br /><span className="num">{d.slice(8)}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">Done</th>
                </tr>
              </thead>
              <tbody>
                {activities.filter((a) => a.active || sessions.some((s) => s.activity_id === a.id)).map((a) => {
                  const mine = sessions.filter((s) => s.activity_id === a.id);
                  const credits = mine.map((s) => sessionCredit(s, today, modeOf.get(s.scheduled_date), a.is_essential)).filter((c): c is number => c !== null);
                  return (
                    <tr key={a.id} className="border-b border-border last:border-0">
                      <th scope="row" className="px-5 py-2.5 text-left font-normal">
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-text-3">{a.area_id ? areaName.get(a.area_id) : 'No area'} · {minutesLabel(a.planned_minutes)}{a.is_essential ? ' · essential' : ''}</p>
                      </th>
                      {days.map((d) => {
                        const s = mine.filter((x) => x.scheduled_date === d).sort((x, y) => Number(!!x.rescheduled_from) - Number(!!y.rescheduled_from)).at(-1);
                        const c = s ? CELL[effective(s)] : undefined;
                        return (
                          <td key={d} className={cn('px-1 py-2 text-center', ['recovery', 'rest'].includes(modeOf.get(d) ?? '') && 'bg-surface-2')}>
                            {c ? <span className={cn('text-base', c.cls)} title={`${c.label}${s?.actual_minutes != null ? `, ${s.actual_minutes} min` : ''}`}>{c.sym}<span className="sr-only">{c.label}</span></span> : <span className="text-text-3/40" aria-label="Not scheduled">·</span>}
                          </td>
                        );
                      })}
                      <td className="num px-3 py-2 text-right text-xs text-text-2">{credits.length ? `${credits.reduce((x, y) => x + y, 0)}/${credits.length}` : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-border-strong text-xs text-text-2">
                  <th scope="row" className="px-5 py-2 text-left font-medium">Minutes: actual / planned</th>
                  {days.map((d) => {
                    const ds = sessions.filter((s) => s.scheduled_date === d && s.status !== 'rescheduled');
                    const planned = ds.filter((s) => s.activity_id).reduce((x, s) => x + (s.planned_minutes ?? 0), 0);
                    const actual = ds.reduce((x, s) => x + (s.actual_minutes ?? 0), 0);
                    return <td key={d} className="num px-1 py-2 text-center">{actual}<span className="text-text-3">/{planned}</span></td>;
                  })}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {view === 'kanban' && (
        <div className="grid gap-4 md:grid-cols-4">
          {([['Planned', ['planned']], ['In progress', ['in_progress']], ['Done', ['completed', 'partial']], ['Missed or skipped', ['missed', 'skipped']]] as const).map(([title, sts]) => {
            const list = sessions.filter((s) => (sts as readonly string[]).includes(effective(s))).sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
            return (
              <Card key={title}>
                <CardHeader title={title} description={`${list.length} this week`} />
                <CardBody className="space-y-2">
                  {list.map((s) => (
                    <div key={s.id} className="rounded-md border border-border bg-surface-2 px-3 py-2">
                      <p className="text-sm font-medium">{s.title}</p>
                      <p className="num text-xs text-text-3">{formatDate(s.scheduled_date, { weekday: 'short', month: 'short', day: 'numeric' })} · {minutesLabel(s.actual_minutes ?? s.planned_minutes ?? 0)}{s.activity_id ? '' : ' · ad hoc'}</p>
                    </div>
                  ))}
                  {list.length === 0 && <p className="text-xs text-text-3">None.</p>}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      {(view === 'month' || view === 'quarter') && (
        <Card>
          <CardHeader title={view === 'month' ? 'Habit consistency, last 5 weeks' : 'Habit consistency, last 13 weeks'} description="Share of each day's planned sessions completed (partial counts half). Gray = nothing planned or excluded." />
          <CardBody>
            <ConsistencyHeatmap
              today={today}
              weeks={view === 'month' ? 5 : 13}
              weekStartsOn={prefs.week_starts_on}
              days={dateRange(rangeStart, rangeEnd).map((d) => {
                const credits = sessions.filter((s) => s.scheduled_date === d).map((s) => sessionCredit(s, today, modeOf.get(d), activities.find((a) => a.id === s.activity_id)?.is_essential ?? false)).filter((c): c is number => c !== null);
                return { date: d, value: credits.length ? credits.reduce((x, y) => x + y, 0) / credits.length : null, n: credits.length };
              })}
            />
          </CardBody>
        </Card>
      )}

      {view === 'plan' && (
        <div className="space-y-5">
          <Card>
            <CardHeader title="Standard work" description="Recurring and one-time activities. Sessions are generated from these each day." />
            <CardBody className="divide-y divide-border p-0">
              {activities.map((a) => (
                <div key={a.id} className="px-5 py-3">
                  <ActivityEditor activity={a} areas={areas} competencies={competencies} goals={goals} activities={activities}
                    summary={<div className="flex flex-wrap items-center gap-2">
                      <span className={cn('font-medium', !a.active && 'text-text-3 line-through')}>{a.title}</span>
                      <Badge>{describeRecurrence(a)}</Badge>
                      <Badge>{minutesLabel(a.planned_minutes)}</Badge>
                      {a.is_essential && <Badge tone="accent">Essential{a.minimum_minutes ? ` · ${a.minimum_minutes}m min` : ''}</Badge>}
                      {a.weekly_target_sessions && <Badge>{a.weekly_target_sessions}×/week target</Badge>}
                      {!a.active && <Badge>Paused</Badge>}
                    </div>} />
                </div>
              ))}
              {activities.length === 0 && <p className="px-5 py-4 text-sm text-text-2">No activities yet.</p>}
            </CardBody>
          </Card>
          <Card id="new">
            <CardHeader title="Add activity" />
            <CardBody><ActivityEditor areas={areas} competencies={competencies} goals={goals} activities={activities} startOpen /></CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
