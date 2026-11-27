import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, CardBody, CardHeader, PageHeader } from '@/components/ui';
import { addDays, diffDays, formatDate } from '@/lib/dates';
import { loadBase, rows } from '@/lib/data/snapshot';
import { EXERCISES } from '@/lib/exercises';
import type { Area, Assessment, AssessmentResult, Competency } from '@/lib/types';
import { cn } from '@/lib/utils';
import { NewAssessmentForm } from './assessment-client';

export const metadata: Metadata = { title: 'Assessment Center' };

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams;
  const { supabase, today } = await loadBase();
  const [assessments, results, competencies, areas] = await Promise.all([
    rows<Assessment>(supabase.from('assessments').select('*').order('name')),
    rows<AssessmentResult>(supabase.from('assessment_results').select('id, assessment_id, purpose, score_pct, raw_score, taken_at, evaluator, confidence, source').order('taken_at', { ascending: false })),
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false).order('sort_order')),
  ]);
  if (result) {
    const r = results.find((x) => x.id === result);
    if (r) { const { redirect } = await import('next/navigation'); redirect(`/assessments/${r.assessment_id}#${r.id}`); }
  }
  const compName = new Map(competencies.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Assessment Center" description="Standardized measurement. Benchmarks drive trends; practice results are stored separately so they cannot inflate progress." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card>
          <CardHeader title="Assessments" description={`${assessments.length} defined · ${results.filter((r) => r.purpose === 'benchmark').length} benchmark results`} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">Assessment</th><th className="px-2 py-2 text-left font-medium">Type</th><th className="px-2 py-2 text-right font-medium">Benchmarks</th><th className="px-2 py-2 text-right font-medium">Practice</th><th className="px-2 py-2 text-right font-medium">Latest</th><th className="px-5 py-2 text-right font-medium">Due</th></tr></thead>
              <tbody>
                {assessments.map((a) => {
                  const mine = results.filter((r) => r.assessment_id === a.id);
                  const bm = mine.filter((r) => r.purpose === 'benchmark');
                  const latest = mine[0];
                  const lastBm = bm[0];
                  const due = a.recurrence_days ? (lastBm ? addDays(lastBm.taken_at.slice(0, 10), a.recurrence_days) : today) : null;
                  return (
                    <tr key={a.id} className="border-b border-border last:border-0 hover:bg-surface-2/50">
                      <td className="px-5 py-2.5"><Link href={`/assessments/${a.id}`} className="font-medium hover:text-accent hover:underline">{a.name}</Link><p className="text-xs text-text-3">{a.competency_id ? compName.get(a.competency_id) : 'No competency'}{!a.active ? ' · inactive' : ''}</p></td>
                      <td className="px-2"><Badge>{a.kind.replace('_', ' ')}</Badge></td>
                      <td className="num px-2 text-right">{bm.length}</td>
                      <td className="num px-2 text-right text-text-3">{mine.length - bm.length}</td>
                      <td className="num px-2 text-right">{latest ? (latest.score_pct ?? latest.raw_score) : '–'}</td>
                      <td className={cn('num px-5 text-right text-xs', due && due <= today ? 'font-medium text-warn' : 'text-text-3')}>{due ? (due <= today ? (lastBm ? `Due ${formatDate(due)}` : 'Baseline needed') : `in ${diffDays(due, today)}d`) : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {assessments.length === 0 && <CardBody><p className="text-sm text-text-2">No assessments yet. Create one, starting from a standard benchmark if it fits.</p></CardBody>}
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="New assessment" description="Each assessment starts at version 1. Changing method or difficulty later creates a new version." />
            <CardBody><NewAssessmentForm competencies={competencies} areas={areas} templates={EXERCISES.filter((e) => e.config && 'rubric' in e.config).map((e) => ({ key: e.key, name: e.name, methodology: `${e.description} ${e.instructions}`, difficulty: e.difficulty, seconds: e.durationSeconds ?? null, rubric: (e.config!.rubric as string[]).join('\n') }))} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Measurement rules" />
            <CardBody>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-text-2">
                <li>Trends compare benchmark results of the same version only, so method and difficulty match.</li>
                <li>Practice results are kept, shown, and excluded from trends.</li>
                <li>Self and AI evaluations are capped at medium confidence and carry their limitations.</li>
                <li>A version with results cannot be edited; create a new version instead.</li>
                <li>Results never change a competency level automatically. Cite them as evidence instead.</li>
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
