import type { Metadata } from 'next';
import { Badge, Card, CardBody, CardHeader, PageHeader } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { loadSnapshot, rows } from '@/lib/data/snapshot';
import { suggestReviews } from '@/lib/engine/briefing';
import type { CorrectiveAction } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ActionForm, ActionStatus, PdcaForm, PdcaStep, RcaForm, ReviewForm } from './improvement-client';

export const metadata: Metadata = { title: 'Continuous Improvement' };

interface Rca { id: string; problem: string; whys: { why: string }[]; root_cause: string | null; competency_id: string | null; created_at: string }
interface Pdca { id: string; title: string; plan: string | null; do_notes: string | null; check_notes: string | null; act_notes: string | null; stage: 'plan' | 'do' | 'check' | 'act' | 'closed'; created_at: string }
interface Review { id: string; kind: string; period_start: string; wins: string | null; gaps: string | null; lessons: string | null; next_focus: string | null; metrics: Record<string, number | null> }

const STATUS_TONE: Record<string, 'neutral' | 'accent' | 'good' | 'warn' | 'risk'> = { open: 'neutral', in_progress: 'accent', done: 'warn', verified_effective: 'good', ineffective: 'risk', cancelled: 'neutral' };

export default async function ImprovementPage() {
  const s = await loadSnapshot();
  const [actions, rcas, cycles, reviews] = await Promise.all([
    rows<CorrectiveAction>(s.supabase.from('corrective_actions').select('*').order('created_at', { ascending: false })),
    rows<Rca>(s.supabase.from('root_cause_analyses').select('*').order('created_at', { ascending: false }).limit(10)),
    rows<Pdca>(s.supabase.from('pdca_cycles').select('*').order('created_at', { ascending: false }).limit(10)),
    rows<Review>(s.supabase.from('weekly_reviews').select('*').order('period_start', { ascending: false }).limit(6)),
  ]);
  const plateaus = s.versionStats.filter((v) => v.plateau.ok && v.plateau.value).map((v) => ({ versionId: v.version.id, assessmentId: v.assessment.id, name: v.assessment.name }));
  const suggestions = suggestReviews({ plateaus, stalled: s.stalled, adherence28: s.metrics.adherence28 });
  const compName = new Map(s.competencies.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Continuous Improvement" description="Plan, do, check, act. ASCEND flags persistent gaps from data; the root cause is always yours to determine." />
      {suggestions.length > 0 && (
        <Card className="mb-5 border-warn/40">
          <CardHeader title="Review suggested" description="Triggered by persistent patterns in your data" />
          <CardBody><ul className="list-disc space-y-1 pl-4 text-sm">{suggestions.map((x) => <li key={x}>{x}</li>)}</ul></CardBody>
        </Card>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Corrective and preventive actions" description={`${actions.filter((a) => ['open', 'in_progress'].includes(a.status)).length} open · ${actions.filter((a) => a.status === 'done').length} awaiting verification`} />
            <CardBody className="divide-y divide-border p-0">
              {actions.map((a) => (
                <div key={a.id} id={a.id} className="scroll-mt-20 px-5 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{a.action}</p>
                      <p className="text-xs text-text-3">{a.kind} · {a.responsible}{a.due_date ? ` · due ${formatDate(a.due_date)}` : ''}{a.competency_id ? ` · ${compName.get(a.competency_id)}` : ''}</p>
                    </div>
                    <Badge tone={STATUS_TONE[a.status]}>{a.status.replace('_', ' ')}</Badge>
                  </div>
                  <dl className="mt-2 grid gap-1 text-xs text-text-2 sm:grid-cols-2">
                    <div><dt className="inline text-text-3">Gap: </dt><dd className="inline">{a.performance_gap}</dd></div>
                    {a.root_cause && <div><dt className="inline text-text-3">Root cause (yours): </dt><dd className="inline">{a.root_cause}</dd></div>}
                    {a.verification_criteria && <div><dt className="inline text-text-3">Verified when: </dt><dd className="inline">{a.verification_criteria}</dd></div>}
                    {a.effectiveness_review && <div><dt className="inline text-text-3">Effectiveness: </dt><dd className="inline">{a.effectiveness_review}</dd></div>}
                  </dl>
                  {!['verified_effective', 'ineffective', 'cancelled'].includes(a.status) && <ActionStatus action={a} />}
                </div>
              ))}
              {actions.length === 0 && <p className="px-5 py-4 text-sm text-text-2">No actions yet.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="PDCA cycles" />
            <CardBody className="space-y-4">
              {cycles.map((c) => (
                <div key={c.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between"><p className="font-medium">{c.title}</p><Badge tone={c.stage === 'closed' ? 'good' : 'accent'}>{c.stage}</Badge></div>
                  <ol className="mt-2 grid grid-cols-4 gap-1 text-[11px]">{(['plan', 'do', 'check', 'act'] as const).map((st, i) => <li key={st} className={cn('rounded px-2 py-1 text-center', ['plan', 'do', 'check', 'act', 'closed'].indexOf(c.stage) > i ? 'bg-good-soft text-good' : c.stage === st ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-text-3')}>{st}</li>)}</ol>
                  <div className="mt-2 space-y-1 text-xs text-text-2">
                    {c.plan && <p><span className="text-text-3">Plan:</span> {c.plan}</p>}{c.do_notes && <p><span className="text-text-3">Do:</span> {c.do_notes}</p>}
                    {c.check_notes && <p><span className="text-text-3">Check:</span> {c.check_notes}</p>}{c.act_notes && <p><span className="text-text-3">Act:</span> {c.act_notes}</p>}
                  </div>
                  {c.stage !== 'closed' && <PdcaStep id={c.id} stage={c.stage} />}
                </div>
              ))}
              <PdcaForm competencies={s.competencies} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Five Whys" description="Your reasoning, recorded. The system never fills in a cause." />
            <CardBody className="space-y-4">
              {rcas.map((r) => (
                <div key={r.id} className="rounded-lg border border-border p-3 text-sm">
                  <p className="font-medium">{r.problem}</p>
                  <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-xs text-text-2">{r.whys.map((w, i) => <li key={i}>{w.why}</li>)}</ol>
                  <p className="mt-1.5 text-xs"><span className="text-text-3">Root cause: </span>{r.root_cause ?? <span className="text-text-3">not yet determined</span>}</p>
                </div>
              ))}
              <RcaForm competencies={s.competencies} />
            </CardBody>
          </Card>
        </div>
        <div className="space-y-5">
          <Card><CardHeader title="New action" /><CardBody><ActionForm competencies={s.competencies} rcas={rcas.map((r) => ({ id: r.id, label: r.problem.slice(0, 60) }))} /></CardBody></Card>
          <Card>
            <CardHeader title="Performance review" description="Saves a snapshot of your metrics with your reflections" />
            <CardBody className="space-y-4">
              <ReviewForm />
              {reviews.map((r) => (
                <div key={r.id} className="border-t border-border pt-3 text-xs">
                  <p className="font-medium text-text">{r.kind} · {formatDate(r.period_start, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                  <p className="text-text-3">Adherence {r.metrics.adherence_7d ?? 'n/a'}% · gap {r.metrics.gap ?? 'n/a'} · goals on track {r.metrics.goals_on_track ?? 'n/a'}%</p>
                  {r.next_focus && <p className="mt-1 text-text-2"><span className="text-text-3">Next focus:</span> {r.next_focus}</p>}
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
