import type { Metadata } from 'next';
import { ModulePreview } from '@/components/module-preview';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui';
import { loadBase, rows } from '@/lib/data/snapshot';

export const metadata: Metadata = { title: 'Learning Hub' };

const STAGES = ['Exposure', 'Comprehension', 'Retention', 'Application', 'Mastery'];

export default async function LearningPage() {
  const { supabase } = await loadBase();
  const resources = await rows<{ id: string; title: string; kind: string; status: string; progression_stage: number; certification_deadline: string | null }>(supabase.from('learning_resources').select('id, title, kind, status, progression_stage, certification_deadline').order('created_at'));
  return (
    <ModulePreview title="Learning Hub" description="Courses, certifications, books, and paths, tracked from exposure to mastery. Marking a lesson complete is not treated as learning it."
      today={['Courses entered during onboarding are listed below.', 'Learning and reading activities count toward learning consistency.', 'Knowledge checks can be run as knowledge-type assessments in the Assessment Center.']}
      next={['Lesson tracking, learning objectives, hours, and certification deadlines.', 'Progression gates: each stage advances only with a passed check (recall, teach-back, practical assignment, delayed check).', 'Spaced-repetition schedules and active-recall questions.']}>
      <Card>
        <CardHeader title="Your learning resources" />
        <CardBody>
          {resources.length ? (
            <ul className="divide-y divide-border">
              {resources.map((r) => <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{r.title}</span><span className="flex gap-1.5"><Badge>{r.kind}</Badge><Badge tone="accent">{STAGES[r.progression_stage - 1]}</Badge></span></li>)}
            </ul>
          ) : <p className="text-sm text-text-2">No resources yet.</p>}
        </CardBody>
      </Card>
    </ModulePreview>
  );
}
