import type { Metadata } from 'next';
import Link from 'next/link';
import { BenchmarkTrend } from '@/components/charts/charts';
import { ModulePreview } from '@/components/module-preview';
import { Badge, Card, CardBody, CardHeader, Insufficient } from '@/components/ui';
import { loadBase, rows } from '@/lib/data/snapshot';
import { EXERCISES } from '@/lib/exercises';
import type { Assessment, AssessmentResult, AssessmentVersion } from '@/lib/types';

export const metadata: Metadata = { title: 'Communication Lab' };

export default async function CommunicationPage() {
  const { supabase } = await loadBase();
  const results = await rows<AssessmentResult>(supabase.from('assessment_results').select('*').eq('source', 'verbal_edge').order('taken_at'));
  const assessments = results.length ? await rows<Assessment>(supabase.from('assessments').select('*').in('id', [...new Set(results.map((r) => r.assessment_id))])) : [];
  const versions = results.length ? await rows<AssessmentVersion>(supabase.from('assessment_versions').select('*').in('id', [...new Set(results.map((r) => r.version_id))])) : [];
  return (
    <ModulePreview title="Communication Lab" description="Speaking assessment and training, above Verbal Edge, STAGE Academy, and Toastmasters rather than duplicating them."
      today={['Verbal Edge history imports as versioned practice results (Integrations).', 'Seven standard communication benchmarks are available as templates in the Assessment Center.', 'Toastmasters evaluations can be recorded as external assessments with the evaluator named.', 'Rubric scoring with confidence and limitations on every subjective result.']}
      next={['In-browser audio and video recording to private storage with signed playback links.', 'Transcription only with per-recording consent.', 'Objective speech measures where reliable: words per minute, fillers per minute, pause frequency and duration, repeated words, vocabulary diversity.', 'Side-by-side benchmark playback across time.']}>
      <Card>
        <CardHeader title="Verbal Edge practice" description="Imported scored attempts. Practice, not benchmarks: shown here, excluded from trends." action={<Link href="/integrations" className="text-xs font-medium text-accent hover:underline">Import</Link>} />
        <CardBody className="space-y-5">
          {versions.length === 0 ? <Insufficient reason="No Verbal Edge data imported yet. Export a backup from Verbal Edge Settings, then import it on the Integrations page." /> : versions.map((v) => {
            const vr = results.filter((r) => r.version_id === v.id && r.score_pct != null);
            const firsts = vr.filter((r) => !(r.raw_results as { retry?: boolean }).retry);
            const avg = (xs: AssessmentResult[]) => (xs.length ? Math.round(xs.reduce((a, r) => a + r.score_pct!, 0) / xs.length) : null);
            return (
              <div key={v.id}>
                <p className="mb-2 text-sm font-medium">{assessments.find((a) => a.id === v.assessment_id)?.name} <span className="text-xs font-normal text-text-3">v{v.version} · difficulty {v.difficulty}</span></p>
                <div className="mb-2 flex flex-wrap gap-2 text-xs"><Badge>{vr.length} attempts</Badge><Badge>First-attempt mean {avg(firsts) ?? '–'}</Badge><Badge>Retry mean {avg(vr.filter((r) => (r.raw_results as { retry?: boolean }).retry)) ?? '–'}</Badge></div>
                <BenchmarkTrend benchmarks={[]} practice={vr.map((r) => ({ date: r.taken_at, score: r.score_pct! }))} />
              </div>
            );
          })}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Standard benchmarks" description="Fixed formats so results stay comparable" />
        <CardBody><ul className="divide-y divide-border">{EXERCISES.filter((e) => e.module === 'communication').map((e) => <li key={e.key} className="py-2 text-sm"><p className="font-medium">{e.name}</p><p className="text-xs text-text-3">{e.description}</p></li>)}</ul></CardBody>
      </Card>
    </ModulePreview>
  );
}
