'use client';

import { useActionState, useTransition } from 'react';
import { Badge, Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { deleteAccount, saveArea, savePreferences, saveProfile, setAreaArchived } from '@/lib/actions/settings';
import type { Area, Preferences, Profile } from '@/lib/types';

function Status({ state }: { state: { error?: string; ok?: string } | undefined }) {
  return <><FormError message={state?.error} />{state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}</>;
}
function Toggle({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--accent)]" />
      <span>{label}{hint && <span className="block text-xs text-text-3">{hint}</span>}</span>
    </label>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(saveProfile, undefined);
  return (
    <form action={action} className="space-y-3">
      <Field label="Name" htmlFor="pf-name"><Input id="pf-name" name="display_name" defaultValue={profile.display_name ?? ''} /></Field>
      <Field label="Vision" htmlFor="pf-vision"><Textarea id="pf-vision" name="vision" rows={3} defaultValue={profile.vision ?? ''} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Time zone" htmlFor="pf-tz" className="col-span-3 sm:col-span-1"><Input id="pf-tz" name="timezone" defaultValue={profile.timezone} required /></Field>
        <Field label="Daily minutes" htmlFor="pf-d"><Input id="pf-d" name="daily_minutes" type="number" min={0} max={1440} defaultValue={profile.daily_minutes ?? ''} /></Field>
        <Field label="Weekly minutes" htmlFor="pf-w"><Input id="pf-w" name="weekly_minutes" type="number" min={0} max={10080} defaultValue={profile.weekly_minutes ?? ''} /></Field>
      </div>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save profile</Button>
    </form>
  );
}

export function AiForm({ prefs }: { prefs: Preferences }) {
  const [state, action, pending] = useActionState(savePreferences, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="section" value="ai" />
      <Toggle name="ai_enabled" label="Use AI coaching" defaultChecked={prefs.ai_enabled} hint="Sends metrics, competency and goal names, levels, and assessment scores to the AI provider when you ask for coaching." />
      <Toggle name="ai_allow_sensitive" label="Also send notes, feedback, vision, and corrective-action text" defaultChecked={prefs.ai_allow_sensitive} hint="Off by default. Free-text fields can contain personal information." />
      <p className="flex items-center gap-2 text-xs text-text-3"><Badge>Recordings</Badge>Never sent in this version. Transcription and recording analysis will ask for consent per recording.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Preferred provider" htmlFor="ai-p"><Select id="ai-p" name="ai_provider" defaultValue={prefs.ai_provider ?? ''}><option value="">Server default</option><option value="anthropic">Anthropic</option><option value="openai">OpenAI</option></Select></Field>
        <Field label="Tone" htmlFor="ai-t"><Select id="ai-t" name="ai_tone" defaultValue={prefs.ai_tone}><option value="direct">Direct</option><option value="supportive">Supportive</option><option value="analytical">Analytical</option></Select></Field>
        <Field label="Requests per day" htmlFor="ai-l"><Input id="ai-l" name="ai_daily_request_limit" type="number" min={0} max={500} defaultValue={prefs.ai_daily_request_limit} /></Field>
        <Field label="Tokens per month" htmlFor="ai-b"><Input id="ai-b" name="ai_monthly_token_budget" type="number" min={0} defaultValue={prefs.ai_monthly_token_budget} /></Field>
      </div>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save AI settings</Button>
    </form>
  );
}

export function NotificationsForm({ prefs }: { prefs: Preferences }) {
  const [state, action, pending] = useActionState(savePreferences, undefined);
  const n = prefs.notifications;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="section" value="notifications" />
      <div className="grid gap-2 sm:grid-cols-2">
        <Toggle name="n_daily_training" label="Daily training" defaultChecked={!!n.daily_training} />
        <Toggle name="n_assessments" label="Scheduled assessments" defaultChecked={!!n.assessments} />
        <Toggle name="n_reviews_due" label="Spaced repetition reviews" defaultChecked={!!n.reviews_due} />
        <Toggle name="n_milestones" label="Upcoming milestones" defaultChecked={!!n.milestones} />
        <Toggle name="n_weekly_review" label="Weekly performance review" defaultChecked={!!n.weekly_review} />
        <Toggle name="n_corrective_actions" label="Corrective action deadlines" defaultChecked={!!n.corrective_actions} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Daily reminder" htmlFor="nt-r"><Input id="nt-r" name="daily_reminder_time" type="time" defaultValue={prefs.daily_reminder_time?.slice(0, 5) ?? ''} /></Field>
        <Field label="Quiet from" htmlFor="nt-qs"><Input id="nt-qs" name="quiet_hours_start" type="time" defaultValue={prefs.quiet_hours_start?.slice(0, 5) ?? ''} /></Field>
        <Field label="Quiet until" htmlFor="nt-qe"><Input id="nt-qe" name="quiet_hours_end" type="time" defaultValue={prefs.quiet_hours_end?.slice(0, 5) ?? ''} /></Field>
      </div>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save reminders</Button>
    </form>
  );
}

export function WeightsForm({ prefs }: { prefs: Preferences }) {
  const [state, action, pending] = useActionState(savePreferences, undefined);
  const w = prefs.index_weights;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="section" value="weights" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(['adherence', 'assessment', 'retention', 'goals'] as const).map((k) => (
          <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)} htmlFor={`w-${k}`}><Input id={`w-${k}`} name={`w_${k}`} type="number" min={0} max={10} step={0.5} defaultValue={w[k] ?? 0} /></Field>
        ))}
      </div>
      <Field label="Week starts on" htmlFor="wk"><Select id="wk" name="week_starts_on" defaultValue={String(prefs.week_starts_on)}><option value="1">Monday</option><option value="0">Sunday</option><option value="6">Saturday</option></Select></Field>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save</Button>
    </form>
  );
}

export function RetentionForm({ prefs }: { prefs: Preferences }) {
  const [state, action, pending] = useActionState(savePreferences, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="section" value="retention" />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Recordings (days)" htmlFor="rt-r"><Input id="rt-r" name="recording_retention_days" type="number" min={1} max={3650} defaultValue={prefs.recording_retention_days ?? ''} /></Field>
        <Field label="AI outputs (days)" htmlFor="rt-a"><Input id="rt-a" name="ai_output_retention_days" type="number" min={1} max={3650} defaultValue={prefs.ai_output_retention_days ?? ''} /></Field>
      </div>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save</Button>
    </form>
  );
}

export function AreasForm({ areas }: { areas: Area[] }) {
  const [state, action, pending] = useActionState(saveArea, undefined);
  const [, start] = useTransition();
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-1.5">
        {areas.map((a) => (
          <li key={a.id}>
            <button onClick={() => start(() => setAreaArchived(a.id, !a.archived))} title={a.archived ? 'Restore' : 'Archive'}
              className={a.archived ? 'rounded-md border border-dashed border-border-strong px-2 py-1 text-xs text-text-3 line-through' : 'rounded-md border border-border bg-surface-2 px-2 py-1 text-xs'}>{a.name}</button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-3">Tap an area to archive or restore it. Archived areas keep their history.</p>
      <form action={action} className="flex items-end gap-2">
        <Field label="New area" htmlFor="ar-n" className="flex-1"><Input id="ar-n" name="name" required maxLength={80} /></Field>
        <Button size="sm" variant="secondary" type="submit" disabled={pending}>Add</Button>
      </form>
      <Status state={state} />
    </div>
  );
}

export function DangerZone() {
  const [state, action, pending] = useActionState(deleteAccount, undefined);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-2">
        <p className="text-sm font-medium">Export</p>
        <p className="text-sm text-text-2">Download everything in ASCEND as JSON: every table, including the audit log.</p>
        <a href="/api/export" className="inline-flex h-8 items-center rounded-md border border-border-strong px-3 text-xs font-medium hover:bg-surface-2">Download my data</a>
      </div>
      <form action={action} className="space-y-2 rounded-lg border border-risk/30 bg-risk-soft/40 p-4">
        <p className="text-sm font-medium text-risk">Delete account</p>
        <p className="text-sm text-text-2">Permanently deletes your account, all records, and stored media. This cannot be undone. Export first if you want a copy.</p>
        <Field label='Type "DELETE" to confirm' htmlFor="del"><Input id="del" name="confirm" autoComplete="off" /></Field>
        <FormError message={state?.error} />
        <Button variant="danger" size="sm" type="submit" disabled={pending}>Delete everything</Button>
      </form>
    </div>
  );
}
