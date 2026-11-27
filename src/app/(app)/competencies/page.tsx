import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, CardBody, CardHeader, LevelPips, MethodTip, PageHeader } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { loadBase, rows } from '@/lib/data/snapshot';
import type { Area, Competency } from '@/lib/types';
import { cn, LEVEL_LABELS } from '@/lib/utils';
import { CompetencyForm } from './competency-client';

export const metadata: Metadata = { title: 'Competency Matrix' };

export default async function CompetenciesPage() {
  const { supabase, today } = await loadBase();
  const [comps, areas, evidence, criteria] = await Promise.all([
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false).order('name')),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false).order('sort_order')),
    rows<{ competency_id: string }>(supabase.from('competency_evidence').select('competency_id')),
    rows<{ competency_id: string; level: number }>(supabase.from('competency_criteria').select('competency_id, level')),
  ]);
  const evCount = new Map<string, number>();
  evidence.forEach((e) => evCount.set(e.competency_id, (evCount.get(e.competency_id) ?? 0) + 1));
  const critLevels = new Map<string, Set<number>>();
  criteria.forEach((c) => critLevels.set(c.competency_id, (critLevels.get(c.competency_id) ?? new Set()).add(c.level)));

  // Order: area, then parents followed by their subskills.
  const ordered: { c: Competency; depth: number }[] = [];
  const children = (pid: string | null) => comps.filter((c) => c.parent_id === pid);
  const walk = (c: Competency, depth: number) => { ordered.push({ c, depth }); children(c.id).forEach((k) => walk(k, depth + 1)); };
  const groups = [...areas.map((a) => ({ id: a.id as string | null, name: a.name })), { id: null, name: 'No area' }];

  return (
    <>
      <PageHeader title="Competency Matrix" description="Levels change only with evidence against defined criteria. Completing training never raises a level on its own." />
      <div className="mb-5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {LEVEL_LABELS.map((l, i) => (
          <div key={l} className="rounded-lg border border-border bg-surface px-3 py-2">
            <p className="font-semibold">L{i + 1} {l}</p>
            <p className="mt-0.5 text-text-3">{['Understands basic concepts', 'Performs with assistance', 'Performs independently', 'Consistent in challenging conditions', 'Adapts, innovates, teaches'][i]}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader title="Matrix" description={`${comps.length} competencies · ${comps.filter((c) => c.current_level == null).length} not yet assessed`} action={<MethodTip metric="competency.gap" />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-text-3">
                  <th scope="col" className="px-5 py-2 text-left font-medium">Competency</th>
                  <th scope="col" className="px-2 py-2 text-left font-medium">Level (target outlined)</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Gap</th>
                  <th scope="col" className="px-2 py-2 text-left font-medium">Priority</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Evidence</th>
                  <th scope="col" className="px-2 py-2 text-left font-medium">Criteria</th>
                  <th scope="col" className="px-5 py-2 text-right font-medium">Next assessment</th>
                </tr>
              </thead>
              {groups.map((g) => {
                ordered.length = 0;
                comps.filter((c) => c.area_id === g.id && (!c.parent_id || !comps.some((p) => p.id === c.parent_id))).forEach((c) => walk(c, 0));
                if (!ordered.length) return null;
                const list = [...ordered];
                return (
                  <tbody key={g.id ?? 'none'}>
                    <tr><th colSpan={7} scope="rowgroup" className="bg-surface-2 px-5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-text-3">{g.name}</th></tr>
                    {list.map(({ c, depth }) => {
                      const gap = c.current_level != null ? Math.max(c.target_level - c.current_level, 0) : null;
                      const overdue = c.next_assessment_due && c.next_assessment_due < today;
                      const levels = critLevels.get(c.id);
                      return (
                        <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-2/50">
                          <th scope="row" className="px-5 py-2.5 text-left font-normal" style={{ paddingLeft: 20 + depth * 18 }}>
                            <Link href={`/competencies/${c.id}`} className="font-medium hover:text-accent hover:underline">{depth > 0 && <span className="mr-1 text-text-3">└</span>}{c.name}</Link>
                          </th>
                          <td className="px-2"><div className="flex items-center gap-2"><LevelPips current={c.current_level} target={c.target_level} /><span className="text-xs text-text-3">{c.current_level == null ? 'Not assessed' : `L${c.current_level}`}</span></div></td>
                          <td className="num px-2 text-right">{gap ?? '–'}</td>
                          <td className="px-2"><Badge tone={c.priority === 'critical' ? 'risk' : c.priority === 'high' ? 'warn' : 'neutral'}>{c.priority}</Badge></td>
                          <td className="num px-2 text-right">{evCount.get(c.id) ?? 0}</td>
                          <td className="px-2 text-xs text-text-3">{levels?.size ? [...levels].sort().map((l) => `L${l}`).join(' ') : <span className="text-warn">none defined</span>}</td>
                          <td className={cn('num px-5 text-right text-xs', overdue ? 'font-medium text-risk' : 'text-text-3')}>{c.next_assessment_due ? `${overdue ? 'Overdue · ' : ''}${formatDate(c.next_assessment_due)}` : 'Not scheduled'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          </div>
          {comps.length === 0 && <CardBody><p className="text-sm text-text-2">No competencies yet.</p></CardBody>}
        </Card>
        <Card>
          <CardHeader title="Add competency" description="Use a parent to create a subskill." />
          <CardBody><CompetencyForm areas={areas} competencies={comps} /></CardBody>
        </Card>
      </div>
    </>
  );
}
