import type { Metadata } from 'next';
import { ModulePreview } from '@/components/module-preview';
import { Card, CardBody, CardHeader } from '@/components/ui';
import { EXERCISES } from '@/lib/exercises';

export const metadata: Metadata = { title: 'Cognitive Gym' };

export default function CognitivePage() {
  return (
    <ModulePreview title="Cognitive Gym" description="Original memory, attention, and reasoning exercises with immediate and delayed recall measured separately."
      today={['Memory, vocabulary, and digit-span baselines can be created during onboarding or in the Assessment Center.', 'Leadership cognition exercises are defined in the exercise library (below).', 'Results feed benchmark trends and plateau detection like any assessment.']}
      next={['Interactive exercises: working memory, sequential and associative recall, names and faces, number recall, attention control, pattern recognition, mental calculation.', 'Adaptive difficulty with randomized content and timed benchmark tests.', 'Delayed retention tests scheduled automatically.', 'Guided memory techniques: method of loci, chunking, association, visualization.']}>
      <Card>
        <CardHeader title="Leadership cognition exercises" />
        <CardBody><ul className="divide-y divide-border">{EXERCISES.filter((e) => e.module === 'leadership').map((e) => <li key={e.key} className="py-2 text-sm"><p className="font-medium">{e.name}</p><p className="text-xs text-text-3">{e.description}</p></li>)}</ul></CardBody>
      </Card>
      <Card>
        <CardHeader title="What these exercises can and cannot show" />
        <CardBody><p className="text-sm text-text-2">Improvement on a trained exercise shows improvement on that exercise. ASCEND will not claim it transfers to general intelligence or unrelated abilities. Accuracy, response time, difficulty, immediate recall, and delayed recall are tracked as separate measures.</p></CardBody>
      </Card>
    </ModulePreview>
  );
}
