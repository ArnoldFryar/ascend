import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card, CardBody, CardHeader, LevelPips, PageHeader } from '@/components/ui';
import { addDays, formatDate } from '@/lib/dates';
import { loadBase, rows } from '@/lib/data/snapshot';
import type { Area, Assessment, AssessmentResult, Competency, Criterion, Evidence, LevelChange, Session } from '@/lib/types';
import { LEVEL_LABELS, levelLabel, minutesLabel } from '@/lib/utils';
import { CompetencyForm, CriterionForm, DeleteCriterion, EvidenceForm, LevelForm, PrerequisiteForm } from '../competency-client';

export const metadata: Metadata = { title: 'Competency' };

export default async function CompetencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, today } = await loadBase();
  const [[c], all, areas, criteria, evidence, changes, assessments, prereqs, sessions] = await Promise.all([
    rows<Competency>(supabase.from('competencies').select('*').eq('id', id)),
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false)),
    rows<Criterion>(supabase.from('competency_criteria').select('*').eq('competency_id', id).order('level').order('sort_order')),
    rows<Evidence>(supabase.from('competency_evidence').select('*').eq('competency_id', id).order('observed_at', { ascending: false })),
    rows<LevelChange>(supabase.from('competency_level_changes').select('*').eq('competency_id', id).order('created_at', { ascending: false })),
    rows<Assessment>(supabase.from('assessments').select('*').eq('competency_id', id)),
    rows<{ prerequisite_id: string; min_level: number }>(supabase.from('competency_prerequisites').select('prerequisite_id, min_level').eq('competency_id', id)),
    rows<Session>(supabase.from('training_sessions').select('status, actual_minutes, scheduled_date').eq('competency_id', id).gte('scheduled_date', addDays(today, -28))),
  ]);
  if (!c) notFound();
  const results = assessments.length
    ? await rows<AssessmentResult>(supabase.from('assessment_results').select('*').in('assessment_id', assessments.map((a) => a.id)).order('taken_at', { ascending: false }).limit(30))
    : [];
  const aName = new Map(assessments.map((a) => [a.id, a.name]));
  const byId = new Map(all.map((x) => [x.id, x]));
  const subskills = all.filter((x) => x.parent_id === c.id);
  const minutes = sessions.filter((s) => s.status === 'completed' || s.status === 'partial').reduce((a, s) => a + (s.actual_minutes ?? 0), 0);
  const evById = new Map(evidence.map((e) => [e.id, e]));

  return (
    <>
      <PageHeader eyebrow={<Link href="/competencies" className="hover:underline">Competency Matrix</Link>} title={c.name}
        description={c.description ?? undefined} />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4"><p className="text-xs text-text-2">Current level</p><p className="mt-2 font-semibold">{levelLabel(c.current_level)}</p><div className="mt-2"><LevelPips current={c.current_level} target={c.target_level} /></div></div>
        <div className="rounded-xl border border-border bg-surface p-4"><p className="text-xs text-text-2">Target</p><p className="mt-2 font-semibold">{levelLabel(c.target_level)}</p><p className="mt-1 text-xs text-text-3">Priority {c.priority}</p></div>
        <div className="rounded-xl border border-border bg-surface p-4"><p className="text-xs text-text-2">Training, 28 days</p><p className="num mt-2 font-semibold">{minutesLabel(minutes)}</p><p className="mt-1 text-xs text-text-3">Activity, not evidence of level</p></div>
        <div className="rounded-xl border border-border bg-surface p-4"><p className="text-xs text-text-2">Assessment</p><p className="mt-2 font-semibold">{c.last_assessed_at ? `Last ${formatDate(c.last_assessed_at.slice(0, 10))}` : 'Never assessed'}</p><p className={c.next_assessment_due && c.next_assessment_due < today ? 'mt-1 text-xs font-medium text-risk' : 'mt-1 text-xs text-text-3'}>{c.next_assessment_due ? `Next ${formatDate(c.next_assessment_due)}` : 'No date set'}</p></div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Advancement criteria" description="What must be demonstrated to hold each level." />
            <CardBody className="space-y-4">
              {[1, 2, 3, 4, 5].map((lv) => {
                const list = criteria.filter((x) => x.level === lv);
                return (
                  <div key={lv} className="border-b border-border pb-3 last:border-0 last:pb-0">
                    <p className="text-xs font-semibold text-text-2">L{lv} {LEVEL_LABELS[lv - 1]}</p>
                    <ul className="mt-1.5 space-y-2">
                      {list.map((x) => {
                        const ev = evidence.filter((e) => e.criterion_id === x.id);
                        return (
                          <li key={x.id} className="text-sm">
                            <div className="flex items-start justify-between gap-2"><span>{x.description}</span><DeleteCriterion id={x.id} competencyId={c.id} /></div>
                            {x.evidence_required && <p className="text-xs text-text-3">Evidence: {x.evidence_required}</p>}
                            <p className="mt-0.5 text-xs">{ev.length ? <span className="text-good">{ev.length} piece{ev.length === 1 ? '' : 's'} of evidence</span> : <span className="text-text-3">No evidence yet</span>}</p>
                          </li>
                        );
                      })}
                    </ul>
                    <CriterionForm competencyId={c.id} level={lv} />
                  </div>
                );
              })}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Evidence" description={`${evidence.length} item${evidence.length === 1 ? '' : 's'}`} />
            <CardBody className="space-y-5">
              {evidence.length > 0 && (
                <ul className="divide-y divide-border">
                  {evidence.map((e) => (
                    <li key={e.id} className="py-2.5 first:pt-0">
                      <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium">{e.title}</p><Badge>{e.kind.replace('_', ' ')}</Badge>{e.source !== 'manual' && <Badge tone="accent">{e.source.replace('_', ' ')}</Badge>}</div>
                      {e.description && <p className="mt-0.5 text-xs text-text-2">{e.description}</p>}
                      <p className="mt-0.5 text-xs text-text-3">{formatDate(e.observed_at.slice(0, 10), { month: 'short', day: 'numeric', year: 'numeric' })}{e.criterion_id ? ` · L${criteria.find((x) => x.id === e.criterion_id)?.level} criterion` : ''}{e.url && <> · <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">link</a></>}</p>
                    </li>
                  ))}
                </ul>
              )}
              <EvidenceForm competencyId={c.id} criteria={criteria} results={results.map((r) => ({ id: r.id, label: `${aName.get(r.assessment_id)} · ${r.taken_at.slice(0, 10)} · ${r.score_pct ?? r.raw_score ?? '–'} (${r.purpose})` }))} />
            </CardBody>
          </Card>
          {assessments.length > 0 && (
            <Card>
              <CardHeader title="Linked assessments" />
              <CardBody>
                <ul className="space-y-2 text-sm">{assessments.map((a) => <li key={a.id}><Link href={`/assessments/${a.id}`} className="font-medium hover:underline">{a.name}</Link> <span className="text-xs text-text-3">· {results.filter((r) => r.assessment_id === a.id).length} results</span></li>)}</ul>
              </CardBody>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Record a level" description="Requires evidence for every criterion at the new level." />
            <CardBody><LevelForm competency={c} criteria={criteria} evidence={evidence} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Assessment history" />
            <CardBody>
              {changes.length ? (
                <ol className="space-y-3">
                  {changes.map((ch) => (
                    <li key={ch.id} className="text-sm">
                      <p className="font-medium">{levelLabel(ch.from_level)} → {levelLabel(ch.to_level)}</p>
                      <p className="text-xs text-text-3">{formatDate(ch.created_at.slice(0, 10), { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                      <p className="mt-1 text-xs text-text-2">{ch.rationale}</p>
                      {ch.evidence_ids.length > 0 && <p className="mt-1 text-[11px] text-text-3">Evidence: {ch.evidence_ids.map((e) => evById.get(e)?.title ?? 'removed').join('; ')}</p>}
                    </li>
                  ))}
                </ol>
              ) : <p className="text-sm text-text-2">No levels recorded.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Structure" />
            <CardBody className="space-y-4 text-sm">
              <div><p className="mb-1 text-xs font-medium text-text-3">Subskills</p>{subskills.length ? <ul className="space-y-1">{subskills.map((x) => <li key={x.id} className="flex justify-between"><Link href={`/competencies/${x.id}`} className="hover:underline">{x.name}</Link><span className="text-xs text-text-3">{levelLabel(x.current_level)}</span></li>)}</ul> : <p className="text-xs text-text-3">None</p>}</div>
              <div><p className="mb-1 text-xs font-medium text-text-3">Prerequisites</p>{prereqs.length ? <ul className="space-y-1">{prereqs.map((p) => { const pc = byId.get(p.prerequisite_id); const met = (pc?.current_level ?? 0) >= p.min_level; return <li key={p.prerequisite_id} className="flex justify-between"><span>{pc?.name} at L{p.min_level}</span><Badge tone={met ? 'good' : 'neutral'}>{met ? 'Met' : 'Not yet'}</Badge></li>; })}</ul> : <p className="text-xs text-text-3">None</p>}</div>
              <PrerequisiteForm competencyId={c.id} competencies={all} />
              {c.required_skills.length > 0 && <div><p className="mb-1 text-xs font-medium text-text-3">Required skills</p><div className="flex flex-wrap gap-1">{c.required_skills.map((s) => <Badge key={s}>{s}</Badge>)}</div></div>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Edit" />
            <CardBody><CompetencyForm competency={c} areas={areas} competencies={all} /></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
