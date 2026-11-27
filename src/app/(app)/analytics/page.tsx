import type { Metadata } from 'next';
import Link from 'next/link';
import { MinutesByCategory, WeeklyTrend } from '@/components/charts/charts';
import { Badge, Card, CardBody, CardHeader, Insufficient, MethodTip, PageHeader, Section, Stat } from '@/components/ui';
import { addDays, weekStart } from '@/lib/dates';
import { loadSnapshot } from '@/lib/data/snapshot';
import { adherence, benchmarkSeries, minutesInvested } from '@/lib/metrics/compute';
import { metricList } from '@/lib/metrics/definitions';
import { minutesLabel } from '@/lib/utils';

export const metadata: Metadata = { title: 'Performance Analytics' };

export default async function AnalyticsPage() {
  const s = await loadSnapshot();
  const { metrics: m, today } = s;

  // Weekly trend, last 12 full or partial weeks.
  const thisWeek = weekStart(today, s.prefs.week_starts_on);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, -7 * (11 - i)));
  const weekly = weeks.map((w) => {
    const win = { start: w, end: addDays(w, 6) > today ? today : addDays(w, 6) };
    const a = adherence({ sessions: s.sessions, dayPlans: s.dayPlans, activities: s.activities, today, window: win });
    const mins = minutesInvested(s.sessions, win);
    return { week: w, adherence: a.ok ? a.value : null, minutes: mins.ok ? mins.value : 0 };
  });
  const rolling = weekly.map((w, i) => {
    const slice = weekly.slice(Math.max(0, i - 3), i + 1);
    return { ...w, rolling: Math.round(slice.reduce((a, x) => a + x.minutes, 0) / slice.length) };
  });
  const minuteValues = weekly.slice(-8).map((w) => w.minutes);
  const mean = minuteValues.reduce((a, b) => a + b, 0) / Math.max(minuteValues.length, 1);
  const sd = Math.sqrt(minuteValues.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(minuteValues.length, 1));

  const areaName = new Map(s.areas.map((a) => [a.id, a.name]));
  const byArea = [...s.minutesByArea28.entries()].filter(([, v]) => v > 0).map(([id, minutes]) => ({ name: id ? (areaName.get(id) ?? 'Other') : 'No area', minutes }));

  // Effort vs measured change per competency (30 days).
  const series = benchmarkSeries(s.results.filter((r) => r.taken_at >= `${addDays(today, -29)}T00:00:00Z`));
  const effort = s.competencies.map((c) => {
    const linked = s.assessments.filter((a) => a.competency_id === c.id).map((a) => a.id);
    const changes = [...series.values()].filter((v) => linked.includes(v[0]!.assessment_id) && v.length >= 2).map((v) => v[v.length - 1]!.score_pct! - v[0]!.score_pct!);
    const minutes = s.sessions.filter((x) => x.competency_id === c.id && (x.status === 'completed' || x.status === 'partial') && x.scheduled_date >= addDays(today, -29)).reduce((a, x) => a + (x.actual_minutes ?? 0), 0);
    return { c, minutes, change: changes.length ? Math.round(Math.max(...changes) * 10) / 10 : null, comparable: changes.length };
  }).filter((e) => e.minutes > 0 || e.comparable > 0).sort((a, b) => b.minutes - a.minutes);
  const stalledIds = new Set(s.stalled.map((x) => x.competencyId));

  return (
    <>
      <PageHeader title="Performance Analytics" description="Leading indicators show execution. Lagging indicators show capability. Patterns here are correlations; none establishes cause." />
      <Section title="Leading indicators" className="mb-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Adherence, 7 days" metric="training.adherence" value={m.adherence7} unit="%" />
          <Stat label="Adherence, 28 days" metric="training.adherence" value={m.adherence28} unit="%" />
          <Stat label="Time invested, 28 days" metric="training.minutes" value={m.minutes28.ok ? { ...m.minutes28, value: minutesLabel(m.minutes28.value) } : m.minutes28} />
          <Stat label="Training days, 7 days" metric="training.frequency" value={m.frequency7} unit="of 7" />
          <Stat label="Benchmarks, 30 days" metric="assessment.frequency" value={{ ok: true, value: m.assessmentFrequency30 }} />
          <Stat label="Learning consistency" metric="learning.consistency" value={{ ok: true, value: m.learningConsistency }} unit="of 4 weeks" />
        </div>
      </Section>
      <Section title="Lagging indicators" className="mb-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Competency gap" metric="competency.gap" value={m.gap} unit="levels" sub={m.gap.ok ? `${m.gap.unassessed} unassessed` : undefined} />
          <Stat label="Evidenced level increases, 90 days" metric="competency.level_changes" value={{ ok: true, value: m.levelIncreases90 }} />
          <Stat label="Latest benchmark mean" value={m.benchmarkMean} unit="/100" sub={m.benchmarkMean.ok ? `across ${m.benchmarkMean.n} assessments` : undefined} />
          <Stat label="Delayed recall" metric="retention.recall_rate" value={m.recall} unit="%" />
          <Stat label="Goals on track" metric="goals.on_track" value={m.goalsOnTrack} unit="%" />
          <Stat label="Development index" metric="index.development" value={s.index} />
        </div>
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Weekly adherence" description="Last 12 weeks. Weeks with fewer than 3 resolved sessions show no point." action={<MethodTip metric="training.adherence" />} />
          <CardBody><WeeklyTrend data={weekly} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Weekly time and variance" description="Actual minutes with a 4-week rolling average" action={<MethodTip metric="training.minutes" />} />
          <CardBody>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-xs text-text-3"><th className="py-1.5 text-left font-medium">Week of</th><th className="py-1.5 text-right font-medium">Minutes</th><th className="py-1.5 text-right font-medium">4-wk avg</th><th className="py-1.5 text-right font-medium">vs avg</th></tr></thead>
              <tbody>{rolling.slice(-8).map((w) => <tr key={w.week} className="border-b border-border/60"><td className="num py-1.5">{w.week}</td><td className="num py-1.5 text-right">{w.minutes}</td><td className="num py-1.5 text-right text-text-2">{w.rolling}</td><td className="num py-1.5 text-right text-text-3">{w.rolling ? `${w.minutes - w.rolling > 0 ? '+' : ''}${w.minutes - w.rolling}` : '–'}</td></tr>)}</tbody>
            </table>
            <p className="mt-3 text-xs text-text-3">8-week mean {Math.round(mean)} min, standard deviation {Math.round(sd)} min{mean > 0 ? ` (coefficient of variation ${Math.round((sd / mean) * 100)}%)` : ''}. Lower variation means steadier execution.</p>
          </CardBody>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Training distribution" description="Actual minutes by area, last 28 days" />
          <CardBody>{byArea.length ? <MinutesByCategory data={byArea} label="Training distribution by area" /> : <Insufficient reason="No logged training time in the last 28 days." />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Effort versus measured change" description="Last 30 days, per competency" action={<MethodTip metric="analytics.time_without_change" />} />
          <CardBody className="p-0">
            {effort.length ? (
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">Competency</th><th className="px-2 py-2 text-right font-medium">Time</th><th className="px-2 py-2 text-right font-medium">Benchmark change</th><th className="px-5 py-2 text-right font-medium">Flag</th></tr></thead>
                <tbody>{effort.map((e) => (
                  <tr key={e.c.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-2"><Link href={`/competencies/${e.c.id}`} className="hover:underline">{e.c.name}</Link></td>
                    <td className="num px-2 text-right">{minutesLabel(e.minutes)}</td>
                    <td className="num px-2 text-right">{e.change == null ? <span className="text-xs text-text-3">no comparable benchmarks</span> : `${e.change > 0 ? '+' : ''}${e.change} pts`}</td>
                    <td className="px-5 text-right">{stalledIds.has(e.c.id) ? <Badge tone="warn">Time, no change</Badge> : null}</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <div className="p-5"><Insufficient reason="Link training activities and assessments to competencies to compare effort with measured change." /></div>}
            <p className="border-t border-border px-5 py-3 text-xs text-text-3">Correlation only. A flat benchmark next to many training hours may mean the practice targets something else, the benchmark lags, or the method needs changing. It does not prove the training is ineffective.</p>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Skill-specific trends" description="Benchmarks per assessment version" />
        <CardBody className="p-0">
          {s.versionStats.length ? (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">Assessment</th><th className="px-2 py-2 text-right font-medium">Benchmarks</th><th className="px-2 py-2 text-right font-medium">Change</th><th className="px-2 py-2 text-right font-medium">Velocity</th><th className="px-5 py-2 text-right font-medium">Plateau</th></tr></thead>
              <tbody>{s.versionStats.map((v) => (
                <tr key={v.version.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-2"><Link href={`/assessments/${v.assessment.id}`} className="hover:underline">{v.assessment.name}</Link> <span className="text-xs text-text-3">v{v.version.version}</span></td>
                  <td className="num px-2 text-right">{v.benchmarks}</td>
                  <td className="num px-2 text-right">{v.change.ok ? `${v.change.value > 0 ? '+' : ''}${v.change.value}` : <span className="text-xs text-text-3">insufficient</span>}</td>
                  <td className="num px-2 text-right">{v.velocity.ok ? `${v.velocity.value}/30d` : <span className="text-xs text-text-3">insufficient</span>}</td>
                  <td className="px-5 text-right">{v.plateau.ok ? (v.plateau.value ? <Badge tone="warn">Yes</Badge> : 'No') : <span className="text-xs text-text-3">insufficient</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <div className="p-5"><Insufficient reason="No assessments defined." /></div>}
        </CardBody>
      </Card>

      <Card id="definitions" className="mt-5 scroll-mt-20">
        <CardHeader title="Metric definitions" description="The methodology behind every number in ASCEND" />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">Metric</th><th className="px-2 py-2 text-left font-medium">Type</th><th className="px-2 py-2 text-left font-medium">Methodology</th><th className="px-5 py-2 text-left font-medium">Minimum data</th></tr></thead>
              <tbody>{metricList().map((d) => (
                <tr key={d.key} className="border-b border-border align-top last:border-0">
                  <td className="px-5 py-2.5"><p className="font-medium">{d.name}</p><p className="font-mono text-[11px] text-text-3">{d.key} · {d.unit}</p></td>
                  <td className="px-2 py-2.5 text-xs"><Badge>{d.category}</Badge><p className="mt-1 text-text-3">{d.objectivity.replace('_', ' ')}</p></td>
                  <td className="max-w-xl px-2 py-2.5 text-xs leading-relaxed text-text-2">{d.methodology}</td>
                  <td className="px-5 py-2.5 text-xs text-text-3">{d.minimumData}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </>
  );
}
