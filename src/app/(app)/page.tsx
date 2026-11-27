import type { Metadata } from 'next';
import Link from 'next/link';
import { CompetencyRadar, MinutesByCategory, PlannedVsDone } from '@/components/charts/charts';
import { ConsistencyHeatmap } from '@/components/charts/heatmap';
import { InsightList } from '@/components/insights';
import { Badge, Card, CardBody, CardHeader, Insufficient, LinkButton, MethodTip, PageHeader, Stat, StatusBadge } from '@/components/ui';
import { addDays, diffDays, formatDate, weekStart } from '@/lib/dates';
import { loadSnapshot } from '@/lib/data/snapshot';
import { buildBriefing } from '@/lib/engine/briefing';
import { recommendDay } from '@/lib/engine/recommend';
import { cn, HORIZON_LABELS, minutesLabel } from '@/lib/utils';

export const metadata: Metadata = { title: 'Command Center' };

export default async function CommandCenter() {
  const s = await loadSnapshot();
  const { metrics: m, today } = s;
  const areaName = new Map(s.areas.map((a) => [a.id, a.name]));

  const plateaus = s.versionStats.filter((v) => v.plateau.ok && v.plateau.value)
    .map((v) => ({ versionId: v.version.id, assessmentId: v.assessment.id, name: v.assessment.name, note: v.plateau.ok ? v.plateau.note : undefined }));
  const insights = buildBriefing({
    today, adherence7: m.adherence7, adherence28: m.adherence28, competencies: s.competencies, goals: s.goals,
    goalStatuses: s.goalStatuses, milestones: s.milestones, actions: s.actions, stalled: s.stalled, plateaus,
    hasBenchmarks: s.results.some((r) => r.purpose === 'benchmark'),
  });

  const ws = weekStart(today, s.prefs.week_starts_on);
  const rec = recommendDay({
    today, sessions: s.sessions.filter((x) => x.scheduled_date === today), weekSessions: s.sessions.filter((x) => x.scheduled_date >= ws && x.scheduled_date <= today),
    activities: s.activities, competencies: s.competencies, goals: s.goals, milestones: s.milestones, dayPlan: s.todayPlan,
    defaultMinutes: s.profile.daily_minutes ?? 60, loadRatio: m.load.ok ? m.load.value.ratio : null,
  });
  const priorities = rec.items.filter((i) => i.included).slice(0, 4);

  const assessed = s.competencies.filter((c) => c.current_level != null && !c.parent_id);
  const radar = assessed.map((c) => ({ name: c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name, current: c.current_level!, target: c.target_level }));
  const byArea = [...s.minutesByArea28.entries()].filter(([, v]) => v > 0).map(([id, minutes]) => ({ name: id ? (areaName.get(id) ?? 'Other') : 'No area', minutes }));
  const activeGoals = s.goals.filter((g) => g.horizon !== 'vision' && !['paused', 'abandoned'].includes(s.goalStatuses.get(g.id)?.status ?? ''));
  const upcoming = s.milestones.filter((x) => !x.completed_at && x.due_date >= today).slice(0, 5);
  const goalTitle = new Map(s.goals.map((g) => [g.id, g.title]));

  return (
    <>
      <PageHeader
        eyebrow={formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`Command Center${s.profile.display_name ? ` · ${s.profile.display_name}` : ''}`}
        description="Execution, measured capability, and what is limiting progress. Every number has a documented method; missing data is shown as missing."
        actions={<><LinkButton href="/today" size="sm">Open today</LinkButton><LinkButton href="/coach" size="sm" variant="secondary">AI briefing</LinkButton></>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-8">
        <Stat label="Adherence, 7 days" metric="training.adherence" value={m.adherence7} unit="%" tone={m.adherence7.ok ? (m.adherence7.value >= 85 ? 'good' : m.adherence7.value < 60 ? 'warn' : undefined) : undefined} />
        <Stat label="Time invested, 7 days" metric="training.minutes" value={m.minutes7.ok ? { ...m.minutes7, value: minutesLabel(m.minutes7.value) } : m.minutes7} />
        <Stat label="Training days, 7 days" metric="training.frequency" value={m.frequency7} unit="of 7" />
        <Stat label="Planned vs actual time" metric="training.planned_vs_actual" value={m.plannedVsActual7} unit="%" />
        <Stat label="Benchmarks, 30 days" metric="assessment.frequency" value={{ ok: true, value: m.assessmentFrequency30 }} sub="Practice results excluded" />
        <Stat label="Competency gap" metric="competency.gap" value={m.gap} unit="levels" sub={m.gap.ok ? `${m.gap.unassessed} not yet assessed` : undefined} />
        <Stat label="Goals on track" metric="goals.on_track" value={m.goalsOnTrack} unit="%" sub={m.goalsOnTrack.ok ? `${m.goalsOnTrack.notMeasurable} not measurable` : undefined} />
        <Stat label="Delayed recall" metric="retention.recall_rate" value={m.recall} unit="%" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Performance briefing" description="Rules-based, from your records. Generated every visit; works without AI." action={<LinkButton href="/coach" size="sm" variant="ghost">AI version</LinkButton>} />
          <CardBody><InsightList insights={insights} limit={7} /></CardBody>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Today's priorities" description={`${minutesLabel(rec.used)} of ${minutesLabel(rec.budget)} · ${s.todayPlan ? s.todayPlan.mode.replace('_', ' ') + ' day' : 'no check-in yet'}`} action={<MethodTip metric="readiness.daily" />} />
            <CardBody>
              {priorities.length ? (
                <ol className="space-y-2.5">
                  {priorities.map((p, i) => (
                    <li key={p.sessionId} className="flex gap-3">
                      <span className="num flex size-5 shrink-0 items-center justify-center rounded bg-surface-2 text-[11px] font-semibold text-text-2">{i + 1}</span>
                      <div className="min-w-0"><p className="text-sm font-medium">{p.title} <span className="num font-normal text-text-3">· {minutesLabel(p.minutes)}</span></p><p className="truncate text-xs text-text-3">{p.reasons[0] ?? ''}</p></div>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-sm text-text-2">{rec.done.length ? `Done for today: ${rec.done.length} session${rec.done.length === 1 ? '' : 's'} logged.` : 'Nothing planned for today.'}</p>}
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-text-3">
                <span>Readiness: {s.todayPlan?.energy ? `energy ${s.todayPlan.energy}/5` : 'not reported'}{m.load.ok ? ` · load ${m.load.value.ratio}× usual` : ''}</span>
                <Link href="/today" className="font-medium text-accent hover:underline">Check in</Link>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Development index" description="Optional composite. Weights in Settings." action={<MethodTip metric="index.development" />} />
            <CardBody>
              {s.index.ok ? (
                <div className="flex items-end gap-4">
                  <p className="num text-4xl font-semibold tracking-tight">{s.index.value}</p>
                  <ul className="flex-1 space-y-1 text-xs text-text-2">
                    {s.index.used.map((u) => <li key={u.key} className="flex justify-between"><span className="capitalize">{u.key} <span className="text-text-3">×{u.weight}</span></span><span className="num">{u.value}</span></li>)}
                  </ul>
                </div>
              ) : <Insufficient reason={s.index.reason} />}
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Planned vs completed" description="Sessions per day, last 14 days" action={<MethodTip metric="training.adherence" />} />
          <CardBody><PlannedVsDone data={s.series14} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Training time by area" description="Actual minutes, last 28 days" action={<MethodTip metric="training.minutes" />} />
          <CardBody>{byArea.length ? <MinutesByCategory data={byArea} label="Training minutes by development area" /> : <Insufficient reason="No completed sessions with logged time in the last 28 days." />}</CardBody>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Competency profile" description="Evidenced levels only; unassessed competencies are not plotted" action={<LinkButton href="/competencies" size="sm" variant="ghost">Matrix</LinkButton>} />
          <CardBody>{radar.length >= 3 ? <CompetencyRadar data={radar} /> : <Insufficient reason={`A profile needs at least 3 assessed top-level competencies; ${radar.length} so far. Record levels with evidence in the Competency Matrix.`} />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Goal attainment" description="Status uses documented rules" action={<LinkButton href="/goals" size="sm" variant="ghost">Goals</LinkButton>} />
          <CardBody className="space-y-4">
            {activeGoals.length ? (
              <ul className="divide-y divide-border">
                {activeGoals.slice(0, 6).map((g) => {
                  const st = s.goalStatuses.get(g.id)!;
                  return (
                    <li key={g.id} className="flex items-center justify-between gap-3 py-2 first:pt-0">
                      <div className="min-w-0"><Link href={`/goals#${g.id}`} className="block truncate text-sm font-medium hover:underline">{g.title}</Link><p className="text-xs text-text-3">{HORIZON_LABELS[g.horizon]}{g.target_date ? ` · due ${formatDate(g.target_date)}` : ''}{st.actual != null ? ` · ${st.actual}% of target vs ${st.expected}% expected` : ''}</p></div>
                      <StatusBadge status={st.status} />
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-text-2">No active goals.</p>}
            {upcoming.length > 0 && (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-medium text-text-3">Upcoming milestones</p>
                <ul className="space-y-1.5 text-sm">
                  {upcoming.map((x) => <li key={x.id} className="flex justify-between gap-3"><span className="truncate">{x.title} <span className="text-text-3">· {goalTitle.get(x.goal_id)}</span></span><span className="num shrink-0 text-xs text-text-3">{diffDays(x.due_date, today) === 0 ? 'today' : `in ${diffDays(x.due_date, today)}d`}</span></li>)}
                </ul>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Assessment performance" description="Benchmarks only, compared within the same version" action={<LinkButton href="/assessments" size="sm" variant="ghost">All</LinkButton>} />
          <CardBody className="overflow-x-auto p-0">
            {s.versionStats.filter((v) => v.benchmarks + v.practice > 0).length ? (
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">Assessment</th><th className="px-2 py-2 text-right font-medium">Latest</th><th className="px-2 py-2 text-right font-medium">Change</th><th className="px-2 py-2 text-right font-medium">Velocity</th><th className="px-5 py-2 text-right font-medium">Pattern</th></tr></thead>
                <tbody>
                  {s.versionStats.filter((v) => v.benchmarks + v.practice > 0).map((v) => (
                    <tr key={v.version.id} className="border-b border-border last:border-0">
                      <td className="px-5 py-2.5"><Link href={`/assessments/${v.assessment.id}`} className="font-medium hover:underline">{v.assessment.name}</Link><p className="text-xs text-text-3">v{v.version.version} · difficulty {v.version.difficulty} · {v.benchmarks} benchmark{v.benchmarks === 1 ? '' : 's'}{v.practice ? `, ${v.practice} practice` : ''}</p></td>
                      <td className="num px-2 text-right">{v.latest?.score_pct ?? '–'}</td>
                      <td className={cn('num px-2 text-right', v.change.ok && v.change.value > 0 && 'text-good')}>{v.change.ok ? `${v.change.value > 0 ? '+' : ''}${v.change.value}` : <span className="text-xs text-text-3">insufficient</span>}</td>
                      <td className="num px-2 text-right">{v.velocity.ok ? `${v.velocity.value > 0 ? '+' : ''}${v.velocity.value}/30d` : <span className="text-xs text-text-3">insufficient</span>}</td>
                      <td className="px-5 text-right">{v.plateau.ok ? (v.plateau.value ? <Badge tone="warn">Plateau</Badge> : <Badge tone="good">Changing</Badge>) : <span className="text-xs text-text-3">–</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <div className="p-5"><Insufficient reason="No assessment results yet. Take a baseline in the Assessment Center." /></div>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Bottlenecks and corrective actions" description="Detected patterns, never assumed causes" action={<LinkButton href="/improvement" size="sm" variant="ghost">Improve</LinkButton>} />
          <CardBody className="space-y-3 text-sm">
            {s.stalled.length === 0 && plateaus.length === 0 && s.actions.length === 0 && <p className="text-text-2">No bottlenecks detected from current data. Detection needs comparable benchmarks.</p>}
            {plateaus.map((p) => <p key={p.versionId} className="flex justify-between gap-2"><span>{p.name}</span><Badge tone="warn">Plateau</Badge></p>)}
            {s.stalled.map((x) => <p key={x.competencyId} className="flex justify-between gap-2"><span>{s.competencies.find((c) => c.id === x.competencyId)?.name}</span><Badge tone="warn">{minutesLabel(x.minutes)}, {x.bestChange >= 0 ? '+' : ''}{x.bestChange} pts</Badge></p>)}
            {s.actions.length > 0 && (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-medium text-text-3">Open actions</p>
                <ul className="space-y-1.5">{s.actions.slice(0, 5).map((a) => <li key={a.id} className="flex justify-between gap-2"><Link href={`/improvement#${a.id}`} className="truncate hover:underline">{a.action}</Link><span className={cn('num shrink-0 text-xs', a.due_date && a.due_date < today ? 'text-risk' : 'text-text-3')}>{a.status === 'done' ? 'verify' : a.due_date ? formatDate(a.due_date) : 'no date'}</span></li>)}</ul>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Training consistency" description="Last 12 weeks. Adherence credit per day (completed 1, partial 0.5)." action={<MethodTip metric="training.adherence" />} />
        <CardBody>
          <ConsistencyHeatmap today={today} weeks={12} weekStartsOn={s.prefs.week_starts_on}
            days={s.series84.map((d) => ({ date: d.date, n: d.resolved, value: d.credit }))} />
        </CardBody>
      </Card>
      <p className="mt-6 text-xs text-text-3">Definitions for every metric: <Link href="/analytics#definitions" className="text-accent hover:underline">Performance Analytics</Link>. Data through {formatDate(addDays(today, 0))}.</p>
    </>
  );
}
