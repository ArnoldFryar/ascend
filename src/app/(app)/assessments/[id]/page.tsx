import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BenchmarkTrend } from '@/components/charts/charts';
import { Badge, Card, CardBody, CardHeader, Insufficient, MethodTip, PageHeader } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { loadBase, rows } from '@/lib/data/snapshot';
import { benchmarkChange, benchmarkSeries, improvementVelocity, plateau } from '@/lib/metrics/compute';
import type { Assessment, AssessmentResult, AssessmentVersion, Rubric } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DeleteResult, ResultForm, VersionForm } from '../assessment-client';

export const metadata: Metadata = { title: 'Assessment' };

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await loadBase();
  const [[a], versions, results] = await Promise.all([
    rows<Assessment>(supabase.from('assessments').select('*').eq('id', id)),
    rows<AssessmentVersion>(supabase.from('assessment_versions').select('*').eq('assessment_id', id).order('version', { ascending: false })),
    rows<AssessmentResult>(supabase.from('assessment_results').select('*').eq('assessment_id', id).order('taken_at', { ascending: false })),
  ]);
  if (!a) notFound();
  const rubrics = versions.length ? await rows<Rubric>(supabase.from('assessment_rubrics').select('*').in('version_id', versions.map((v) => v.id)).order('sort_order')) : [];
  const series = benchmarkSeries(results);
  const current = versions[0];
  const rawMethod = a.scoring_method === 'raw_higher_better' || a.scoring_method === 'raw_lower_better';

  return (
    <>
      <PageHeader eyebrow={<Link href="/assessments" className="hover:underline">Assessment Center</Link>} title={a.name}
        description={<span className="flex flex-wrap items-center gap-2"><Badge>{a.kind.replace('_', ' ')}</Badge><Badge>{a.scoring_method.replace(/_/g, ' ')}</Badge>{a.recurrence_days && <span className="text-text-3">every {a.recurrence_days} days</span>}</span>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          {versions.map((v) => {
            const s = series.get(v.id) ?? [];
            const vr = results.filter((r) => r.version_id === v.id);
            const change = benchmarkChange(s); const vel = improvementVelocity(s); const pl = plateau(s);
            const valueOf = (r: AssessmentResult) => (rawMethod ? r.raw_score : r.score_pct);
            return (
              <Card key={v.id}>
                <CardHeader title={`Version ${v.version}${v.id === current?.id ? ' (current)' : ''}`} description={`Difficulty ${v.difficulty}/5${v.time_limit_seconds ? ` · ${v.time_limit_seconds}s limit` : ''} · created ${formatDate(v.created_at.slice(0, 10))}`} />
                <CardBody className="space-y-4">
                  <p className="text-sm text-text-2"><span className="font-medium text-text">Method: </span>{v.methodology}</p>
                  {!rawMethod && (
                    <div className="grid grid-cols-3 gap-3 text-sm">
                      <div><p className="flex items-center gap-1 text-xs text-text-3">Benchmark change <MethodTip metric="assessment.benchmark_change" /></p><p className={cn('num font-semibold', change.ok && change.value > 0 && 'text-good')}>{change.ok ? `${change.value > 0 ? '+' : ''}${change.value} pts` : <span className="text-xs font-normal text-text-3">{change.reason}</span>}</p></div>
                      <div><p className="flex items-center gap-1 text-xs text-text-3">Velocity <MethodTip metric="assessment.velocity" /></p><p className="num font-semibold">{vel.ok ? `${vel.value > 0 ? '+' : ''}${vel.value}/30d` : <span className="text-xs font-normal text-text-3">{vel.reason}</span>}</p></div>
                      <div><p className="flex items-center gap-1 text-xs text-text-3">Pattern <MethodTip metric="assessment.plateau" /></p><p className="font-semibold">{pl.ok ? (pl.value ? <Badge tone="warn">Plateau</Badge> : <Badge tone="good">Changing</Badge>) : <span className="text-xs font-normal text-text-3">{pl.reason}</span>}</p></div>
                    </div>
                  )}
                  {!rawMethod && (s.length > 0 || vr.length > 0) ? (
                    <BenchmarkTrend benchmarks={s.map((r) => ({ date: r.taken_at, score: r.score_pct! }))} practice={vr.filter((r) => r.purpose === 'practice' && r.score_pct != null).map((r) => ({ date: r.taken_at, score: r.score_pct! }))} />
                  ) : vr.length === 0 ? <Insufficient reason="No results for this version yet." /> : null}
                  {vr.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead><tr className="border-b border-border text-xs text-text-3"><th className="py-2 text-left font-medium">Date</th><th className="py-2 text-left font-medium">Purpose</th><th className="py-2 text-right font-medium">{rawMethod ? `Value${a.unit ? ` (${a.unit})` : ''}` : 'Score'}</th><th className="py-2 pl-3 text-left font-medium">Evaluator</th><th className="py-2 text-left font-medium">Details</th><th /></tr></thead>
                        <tbody>
                          {vr.map((r) => (
                            <tr key={r.id} id={r.id} className="scroll-mt-20 border-b border-border align-top last:border-0 target:bg-accent-soft">
                              <td className="num py-2 text-xs">{r.taken_at.slice(0, 10)}</td>
                              <td className="py-2"><Badge tone={r.purpose === 'benchmark' ? 'accent' : 'neutral'}>{r.purpose}</Badge></td>
                              <td className="num py-2 text-right font-medium">{valueOf(r) ?? '–'}</td>
                              <td className="py-2 pl-3 text-xs">{r.evaluator}{r.evaluator_name ? ` (${r.evaluator_name})` : ''}<br /><span className="text-text-3">{r.confidence} confidence</span>{r.source !== 'manual' && <><br /><Badge tone="accent">{r.source.replace('_', ' ')}</Badge></>}</td>
                              <td className="max-w-[260px] py-2 text-xs text-text-2">
                                {r.testing_conditions && <p><span className="text-text-3">Conditions:</span> {r.testing_conditions}</p>}
                                {r.limitations && <p><span className="text-text-3">Limitations:</span> {r.limitations}</p>}
                                {r.feedback && <p><span className="text-text-3">Feedback:</span> {r.feedback}</p>}
                                {r.recommendations && <p><span className="text-text-3">Next:</span> {r.recommendations}</p>}
                              </td>
                              <td className="py-2 text-right"><DeleteResult id={r.id} assessmentId={a.id} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
        <div className="space-y-5">
          {current && (
            <Card>
              <CardHeader title="Record a result" description={`Version ${current.version}`} />
              <CardBody><ResultForm assessmentId={a.id} versionId={current.id} method={a.scoring_method} maxScore={current.max_score} unit={a.unit} timeLimit={current.time_limit_seconds} rubric={rubrics.filter((r) => r.version_id === current.id)} /></CardBody>
            </Card>
          )}
          {current && (
            <Card>
              <CardHeader title="Change the method" description="A new version keeps old results intact; trends restart within the new version." />
              <CardBody><VersionForm assessmentId={a.id} current={{ methodology: current.methodology, difficulty: current.difficulty, time_limit_seconds: current.time_limit_seconds, max_score: current.max_score, rubric: rubrics.filter((r) => r.version_id === current.id).map((r) => `${r.criterion} | ${Number(r.weight)} | ${r.max_points}`).join('\n') }} /></CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
