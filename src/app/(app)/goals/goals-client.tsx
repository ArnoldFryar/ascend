'use client';

import { useActionState, useState, useTransition } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { addMilestone, deleteGoal, logGoalProgress, saveGoal, setGoalStatus, toggleMilestone } from '@/lib/actions/goals';
import { formatDate } from '@/lib/dates';
import type { Area, Competency, Goal, Milestone } from '@/lib/types';
import { cn, HORIZON_LABELS } from '@/lib/utils';

export function GoalForm({ goal, goals, areas, competencies, linked = [], dependsOn = [], today, onDone }: {
  goal?: Goal; goals: Goal[]; areas: Area[]; competencies: Competency[]; linked?: string[]; dependsOn?: string[]; today: string; onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveGoal>>, fd: FormData) => {
    const r = await saveGoal(prev, fd); if (r?.ok) onDone?.(); return r;
  }, undefined);
  const k = goal?.id ?? 'new';
  return (
    <form action={action} className="space-y-3">
      {goal && <input type="hidden" name="id" value={goal.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Horizon" htmlFor={`h-${k}`}><Select id={`h-${k}`} name="horizon" defaultValue={goal?.horizon ?? 'ninety_day'}>{Object.entries(HORIZON_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Area" htmlFor={`a-${k}`}><Select id={`a-${k}`} name="area_id" defaultValue={goal?.area_id ?? ''}><option value="">None</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
      </div>
      <Field label="Title" htmlFor={`t-${k}`}><Input id={`t-${k}`} name="title" required maxLength={200} defaultValue={goal?.title} /></Field>
      <Field label="Part of" htmlFor={`p-${k}`}><Select id={`p-${k}`} name="parent_id" defaultValue={goal?.parent_id ?? ''}><option value="">Top level</option>{goals.filter((g) => g.id !== goal?.id).map((g) => <option key={g.id} value={g.id}>{HORIZON_LABELS[g.horizon]}: {g.title}</option>)}</Select></Field>
      <Field label="Success criteria" htmlFor={`s-${k}`} hint="Observable, so you can tell done from not done."><Textarea id={`s-${k}`} name="success_criteria" rows={2} defaultValue={goal?.success_criteria ?? ''} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Baseline" htmlFor={`b-${k}`}><Input id={`b-${k}`} name="baseline_value" type="number" step="any" defaultValue={goal?.baseline_value ?? ''} /></Field>
        <Field label="Target" htmlFor={`tv-${k}`}><Input id={`tv-${k}`} name="target_value" type="number" step="any" defaultValue={goal?.target_value ?? ''} /></Field>
        <Field label="Unit" htmlFor={`u-${k}`}><Input id={`u-${k}`} name="unit" maxLength={40} defaultValue={goal?.unit ?? ''} placeholder="pts" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start" htmlFor={`sd-${k}`}><Input id={`sd-${k}`} name="start_date" type="date" required defaultValue={goal?.start_date ?? today} /></Field>
        <Field label="Target date" htmlFor={`td-${k}`}><Input id={`td-${k}`} name="target_date" type="date" defaultValue={goal?.target_date ?? ''} /></Field>
      </div>
      <Field label="Linked competencies" htmlFor={`c-${k}`}><Select id={`c-${k}`} name="competencies[]" multiple defaultValue={linked} className="h-24 py-1">{competencies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <Field label="Depends on" htmlFor={`d-${k}`}><Select id={`d-${k}`} name="depends_on[]" multiple defaultValue={dependsOn} className="h-20 py-1">{goals.filter((g) => g.id !== goal?.id).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</Select></Field>
      <Field label="Description" htmlFor={`desc-${k}`}><Textarea id={`desc-${k}`} name="description" rows={2} defaultValue={goal?.description ?? ''} /></Field>
      {!goal && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="checkpoints" defaultChecked className="size-4 accent-[var(--accent)]" />Add 30, 60, and 90-day checkpoints</label>}
      <FormError message={state?.error} />
      {state?.ok && !goal && <p role="status" className="text-sm text-good">{state.ok}</p>}
      <Button type="submit" size="sm" disabled={pending}>{goal ? 'Save goal' : 'Create goal'}</Button>
    </form>
  );
}

export function MilestoneList({ goalId, milestones, today }: { goalId: string; milestones: Milestone[]; today: string }) {
  const [, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const [state, action, pending] = useActionState(addMilestone, undefined);
  return (
    <div className="rounded-md bg-surface-2 p-3">
      <p className="mb-2 text-xs font-medium text-text-3">Milestones</p>
      <ul className="space-y-1.5">
        {milestones.map((m) => (
          <li key={m.id} id={m.id} className="flex items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!m.completed_at} onChange={(e) => start(() => toggleMilestone(m.id, e.target.checked))} className="size-4 accent-[var(--accent)]" />
              <span className={cn(m.completed_at && 'text-text-3 line-through')}>{m.title}</span>
            </label>
            <span className={cn('num text-xs', !m.completed_at && m.due_date < today ? 'font-medium text-risk' : 'text-text-3')}>{!m.completed_at && m.due_date < today ? 'Overdue · ' : ''}{formatDate(m.due_date)}</span>
          </li>
        ))}
        {milestones.length === 0 && <li className="text-xs text-text-3">None.</li>}
      </ul>
      {adding ? (
        <form action={action} className="mt-3 grid grid-cols-[1fr_140px_auto] items-end gap-2">
          <input type="hidden" name="goal_id" value={goalId} />
          <Field label="Milestone" htmlFor={`mt-${goalId}`}><Input id={`mt-${goalId}`} name="title" required className="h-8" /></Field>
          <Field label="Due" htmlFor={`md-${goalId}`}><Input id={`md-${goalId}`} name="due_date" type="date" required className="h-8" /></Field>
          <Button size="sm" type="submit" disabled={pending}>Add</Button>
          <div className="col-span-3"><FormError message={state?.error} /></div>
        </form>
      ) : <Button size="sm" variant="link" className="mt-2 h-auto" onClick={() => setAdding(true)}>Add milestone</Button>}
    </div>
  );
}

export function GoalActions({ goal, goals, areas, competencies, linked, dependsOn, today }: { goal: Goal; goals: Goal[]; areas: Area[]; competencies: Competency[]; linked: string[]; dependsOn: string[]; today: string }) {
  const [panel, setPanel] = useState<'edit' | 'progress' | null>(null);
  const [, start] = useTransition();
  const [pstate, paction, ppending] = useActionState(logGoalProgress, undefined);
  return (
    <div className="border-t border-border pt-3">
      <div className="flex flex-wrap gap-1">
        {goal.target_value != null && <Button size="sm" variant="secondary" onClick={() => setPanel(panel === 'progress' ? null : 'progress')}>Record value</Button>}
        <Button size="sm" variant="ghost" onClick={() => setPanel(panel === 'edit' ? null : 'edit')}>Edit</Button>
        {goal.manual_status ? (
          <Button size="sm" variant="ghost" onClick={() => start(() => setGoalStatus(goal.id, null))}>Reopen</Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => start(() => setGoalStatus(goal.id, 'completed'))}>Mark completed</Button>
            <Button size="sm" variant="ghost" onClick={() => start(() => setGoalStatus(goal.id, 'paused'))}>Pause</Button>
          </>
        )}
        <Button size="sm" variant="ghost" className="text-risk" onClick={() => { if (confirm(`Delete "${goal.title}" and its milestones?`)) start(() => deleteGoal(goal.id)); }}>Delete</Button>
      </div>
      {panel === 'progress' && (
        <form action={paction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="goal_id" value={goal.id} />
          <Field label={`Current value${goal.unit ? ` (${goal.unit})` : ''}`} htmlFor={`v-${goal.id}`}><Input id={`v-${goal.id}`} name="value" type="number" step="any" required className="h-8 w-32" /></Field>
          <Field label="Note" htmlFor={`vn-${goal.id}`} className="flex-1"><Input id={`vn-${goal.id}`} name="note" className="h-8" /></Field>
          <Button size="sm" type="submit" disabled={ppending}>Save</Button>
          <div className="w-full"><FormError message={pstate?.error} /></div>
        </form>
      )}
      {panel === 'edit' && <div className="mt-3"><GoalForm goal={goal} goals={goals} areas={areas} competencies={competencies} linked={linked} dependsOn={dependsOn} today={today} onDone={() => setPanel(null)} /></div>}
    </div>
  );
}
