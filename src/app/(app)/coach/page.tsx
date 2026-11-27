import type { Metadata } from 'next';
import { Citations, InsightList } from '@/components/insights';
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from '@/components/ui';
import { getProvider } from '@/lib/ai/provider';
import { briefingSchema, planAdjustmentSchema } from '@/lib/ai/schemas';
import { loadSnapshot, rows } from '@/lib/data/snapshot';
import { buildBriefing, suggestReviews } from '@/lib/engine/briefing';
import type { AiRecommendation } from '@/lib/types';
import { CoachButtons, Decide } from './coach-client';

export const metadata: Metadata = { title: 'AI Coach' };

const KIND_LABEL: Record<string, string> = { daily_briefing: 'Daily briefing', weekly_report: 'Weekly report', plan_adjustment: 'Plan adjustment' };

export default async function CoachPage() {
  const s = await loadSnapshot();
  const provider = getProvider(s.prefs.ai_provider);
  const recs = await rows<AiRecommendation>(s.supabase.from('ai_recommendations').select('*').order('created_at', { ascending: false }).limit(30));
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const monthStart = new Date(Date.UTC(dayStart.getUTCFullYear(), dayStart.getUTCMonth(), 1)).toISOString();
  const today = recs.filter((r) => r.created_at >= dayStart.toISOString()).length;
  const tokens = recs.filter((r) => r.created_at >= monthStart).reduce((a, r) => a + r.tokens_in + r.tokens_out, 0);
  const actName = new Map(s.activities.map((a) => [a.id, a.title]));

  const plateaus = s.versionStats.filter((v) => v.plateau.ok && v.plateau.value).map((v) => ({ versionId: v.version.id, assessmentId: v.assessment.id, name: v.assessment.name }));
  const rules = buildBriefing({ today: s.today, adherence7: s.metrics.adherence7, adherence28: s.metrics.adherence28, competencies: s.competencies, goals: s.goals, goalStatuses: s.goalStatuses, milestones: s.milestones, actions: s.actions, stalled: s.stalled, plateaus, hasBenchmarks: s.results.some((r) => r.purpose === 'benchmark') });
  const reviews = suggestReviews({ plateaus, stalled: s.stalled, adherence28: s.metrics.adherence28 });
  const ready = s.prefs.ai_enabled && !!provider;

  return (
    <>
      <PageHeader title="AI Coach" description="Coaching grounded in your records. Every statement cites the data behind it; responses that cite records that don't exist are discarded." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {recs.length === 0 && !ready && (
            <Card>
              <CardHeader title="Rules-based coaching" description="Shown while AI is off. Same data, deterministic rules." />
              <CardBody className="space-y-4"><InsightList insights={rules} />{reviews.length > 0 && <div className="rounded-md bg-surface-2 p-3 text-sm"><p className="mb-1 text-xs font-medium text-text-3">Suggested reviews</p><ul className="list-disc space-y-1 pl-4">{reviews.map((r) => <li key={r}>{r}</li>)}</ul></div>}</CardBody>
            </Card>
          )}
          {recs.map((r) => {
            const brief = briefingSchema.safeParse(r.output);
            const plan = planAdjustmentSchema.safeParse(r.output);
            const cited = new Map(r.cited_records.map((c) => [c.id, c]));
            return (
              <Card key={r.id}>
                <CardHeader title={KIND_LABEL[r.kind] ?? r.kind}
                  description={`${new Date(r.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} · ${r.provider} ${r.model} · ${r.tokens_in + r.tokens_out} tokens`}
                  action={<Badge tone={r.status === 'applied' || r.status === 'accepted' ? 'good' : r.status === 'failed' || r.status === 'rejected_validation' ? 'risk' : 'neutral'}>{r.status.replace('_', ' ')}</Badge>} />
                <CardBody className="space-y-4">
                  {r.error && <p className="text-sm text-risk">{r.error}</p>}
                  {r.kind !== 'plan_adjustment' && brief.success && (
                    <>
                      <p className="text-sm leading-relaxed">{brief.data.summary}</p>
                      <InsightList insights={brief.data.insights.map((i) => ({ ...i, citations: i.citations.map((c) => cited.get(c.id) ?? { ...c, label: c.table }) }))} />
                      {brief.data.reflection_questions.length > 0 && <div className="rounded-md bg-surface-2 p-3"><p className="mb-1 text-xs font-medium text-text-3">Reflection questions</p><ul className="list-disc space-y-1 pl-4 text-sm">{brief.data.reflection_questions.map((q) => <li key={q}>{q}</li>)}</ul></div>}
                      {brief.data.data_gaps.length > 0 && <p className="text-xs text-text-3">Data gaps noted: {brief.data.data_gaps.join(' ')}</p>}
                    </>
                  )}
                  {r.kind === 'plan_adjustment' && plan.success && (
                    <>
                      <p className="text-sm leading-relaxed">{plan.data.summary}</p>
                      {plan.data.changes.length === 0 ? <p className="text-sm text-text-2">No changes proposed; the data did not justify any.</p> : (
                        <ul className="divide-y divide-border">
                          {plan.data.changes.map((c, i) => (
                            <li key={i} className="py-2.5 first:pt-0">
                              <p className="text-sm font-medium">
                                {c.type === 'add_activity' ? `Add "${c.title}", ${c.minutes} min on ${c.days?.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')}`
                                  : c.type === 'pause_activity' ? `Pause "${actName.get(c.activity_id!) ?? 'activity'}"`
                                  : `${c.type === 'reduce_minutes' ? 'Reduce' : 'Increase'} "${actName.get(c.activity_id!) ?? 'activity'}" to ${c.minutes} min`}
                              </p>
                              <p className="mt-0.5 text-xs text-text-2">{c.rationale}</p>
                              <Citations items={c.citations.map((x) => cited.get(x.id) ?? { ...x, label: x.table })} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  {r.status === 'proposed' && <Decide id={r.id} applicable={r.requires_approval} />}
                </CardBody>
              </Card>
            );
          })}
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Status" />
            <CardBody className="space-y-3 text-sm">
              <p className="flex justify-between"><span className="text-text-2">AI coaching</span><Badge tone={s.prefs.ai_enabled ? 'good' : 'neutral'}>{s.prefs.ai_enabled ? 'On' : 'Off'}</Badge></p>
              <p className="flex justify-between"><span className="text-text-2">Provider</span><span>{provider ? `${provider.name} · ${provider.model}` : <Badge tone="warn">Not configured</Badge>}</span></p>
              <p className="flex justify-between"><span className="text-text-2">Requests today</span><span className="num">{today} / {s.prefs.ai_daily_request_limit}</span></p>
              <p className="flex justify-between"><span className="text-text-2">Tokens this month</span><span className="num">{tokens.toLocaleString()} / {s.prefs.ai_monthly_token_budget.toLocaleString()}</span></p>
              <p className="flex justify-between"><span className="text-text-2">Notes and reflections sent</span><span>{s.prefs.ai_allow_sensitive ? 'Allowed' : 'Never'}</span></p>
              <p className="flex justify-between"><span className="text-text-2">Recordings sent</span><span>Never</span></p>
              {!ready && <p className="rounded-md bg-surface-2 p-3 text-xs text-text-2">{!provider ? 'Add ANTHROPIC_API_KEY or OPENAI_API_KEY to the server environment.' : 'Turn on AI coaching in Settings.'} Everything else in ASCEND works without it.</p>}
              <LinkButton href="/settings#ai" size="sm" variant="secondary">AI settings</LinkButton>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Ask the coach" description="Plan changes always wait for your approval." />
            <CardBody><CoachButtons disabled={!ready} /></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
