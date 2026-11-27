import type { Metadata } from 'next';
import { Card, CardBody, CardHeader, MethodTip, PageHeader } from '@/components/ui';
import { addDays, formatDate, weekStart } from '@/lib/dates';
import { ensureSessions, loadBase, rows } from '@/lib/data/snapshot';
import { recommendDay } from '@/lib/engine/recommend';
import { trainingLoad } from '@/lib/metrics/compute';
import type { Activity, Area, Competency, DayPlan, Goal, Milestone, Session } from '@/lib/types';
import { minutesLabel } from '@/lib/utils';
import { AdHocForm, CheckIn, MissedList, PlanList } from './today-client';

export const metadata: Metadata = { title: 'Today' };

export default async function TodayPage() {
  const base = await loadBase();
  await ensureSessions(base);
  const { supabase, today, profile, prefs } = base;
  const ws = weekStart(today, prefs.week_starts_on);

  const [sessions, activities, competencies, goals, milestones, dayPlans, areas] = await Promise.all([
    rows<Session>(supabase.from('training_sessions').select('*').gte('scheduled_date', addDays(today, -31)).lte('scheduled_date', today).order('sort_order')),
    rows<Activity>(supabase.from('training_activities').select('*')),
    rows<Competency>(supabase.from('competencies').select('*').eq('archived', false)),
    rows<Goal>(supabase.from('goals').select('*')),
    rows<Milestone>(supabase.from('milestones').select('*').is('completed_at', null)),
    rows<DayPlan>(supabase.from('day_plans').select('*').eq('date', today)),
    rows<Area>(supabase.from('development_areas').select('*').eq('archived', false).order('sort_order')),
  ]);

  const todays = sessions.filter((s) => s.scheduled_date === today);
  const load = trainingLoad(sessions, today);
  const plan = dayPlans[0] ?? null;
  const rec = recommendDay({
    today, sessions: todays, weekSessions: sessions.filter((s) => s.scheduled_date >= ws), activities, competencies, goals, milestones,
    dayPlan: plan, defaultMinutes: profile.daily_minutes ?? 60, loadRatio: load.ok ? load.value.ratio : null,
  });
  const byId = new Map(todays.map((s) => [s.id, s]));
  const missed = sessions.filter((s) => s.scheduled_date < today && s.scheduled_date >= addDays(today, -7) && (s.status === 'planned' || s.status === 'in_progress') && s.activity_id);

  return (
    <>
      <PageHeader
        eyebrow={formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}
        title="Today"
        description="Daily standard work. The plan fits your time budget; every item says why it is here."
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Training plan"
              description={`${minutesLabel(rec.used)} of ${minutesLabel(rec.budget)} budget used or planned`}
              action={<MethodTip metric="readiness.daily" extra={<p>Ranking: need 35%, priority 25%, deadline urgency 20%, weekly deficit 20%. Essentials first, then highest score while time remains.</p>} />}
            />
            <CardBody className="space-y-4">
              <ul className="space-y-1 text-xs text-text-3">{rec.budgetNotes.map((n) => <li key={n}>{n}</li>)}</ul>
              <PlanList
                today={today}
                included={rec.items.filter((i) => i.included).map((i) => ({ ...i, session: byId.get(i.sessionId)! }))}
                deferred={rec.items.filter((i) => !i.included).map((i) => ({ ...i, session: byId.get(i.sessionId)! }))}
                done={rec.done.map((d) => byId.get(d.sessionId)!)}
              />
            </CardBody>
          </Card>
          {missed.length > 0 && (
            <Card>
              <CardHeader title="Missed in the last 7 days" description="Planned sessions never resolved. Log them if you did them, or mark skipped." />
              <CardBody><MissedList sessions={missed} today={today} /></CardBody>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Check-in" description="Sets today's mode and time budget" />
            <CardBody><CheckIn today={today} plan={plan} defaultMinutes={profile.daily_minutes ?? 60} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Training load" description="Recent vs habitual daily minutes" action={<MethodTip metric="readiness.daily" />} />
            <CardBody className="text-sm">
              {load.ok ? (
                <dl className="grid grid-cols-3 gap-3">
                  <div><dt className="text-[11px] text-text-3">Last 3 days</dt><dd className="num font-semibold">{load.value.recentDaily}<span className="text-text-3"> min/d</span></dd></div>
                  <div><dt className="text-[11px] text-text-3">28-day</dt><dd className="num font-semibold">{load.value.baselineDaily}<span className="text-text-3"> min/d</span></dd></div>
                  <div><dt className="text-[11px] text-text-3">Ratio</dt><dd className="num font-semibold">{load.value.ratio}×</dd></div>
                </dl>
              ) : <p className="text-xs text-text-3">{load.reason}</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Add a session" description="Unplanned work. Logged, but not counted in adherence." />
            <CardBody><AdHocForm today={today} areas={areas} competencies={competencies} /></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
