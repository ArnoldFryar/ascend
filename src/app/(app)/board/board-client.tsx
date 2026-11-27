'use client';

import { Pencil, Printer } from 'lucide-react';
import { useActionState, useState, useTransition, type ReactNode } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { saveActivity, setActivityActive } from '@/lib/actions/training';
import type { Activity, Area, Competency, Goal } from '@/lib/types';

export function PrintButton() {
  return <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer />Print</Button>;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ActivityEditor({ activity: a, areas, competencies, goals, activities, summary, startOpen }: {
  activity?: Activity; areas: Area[]; competencies: Competency[]; goals: Goal[]; activities: Activity[]; summary?: ReactNode; startOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!startOpen);
  const [recurrence, setRecurrence] = useState(a?.recurrence ?? 'weekly');
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveActivity>>, fd: FormData) => {
    const r = await saveActivity(prev, fd);
    if (r?.ok && a) setOpen(false);
    return r;
  }, undefined);
  const [, start] = useTransition();

  return (
    <div>
      {summary && (
        <div className="flex items-center justify-between gap-3">
          {summary}
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Pencil />Edit</Button>
            {a && <Button size="sm" variant="ghost" onClick={() => start(() => setActivityActive(a.id, !a.active))}>{a.active ? 'Pause' : 'Resume'}</Button>}
          </div>
        </div>
      )}
      {open && (
        <form action={action} className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {a && <input type="hidden" name="id" value={a.id} />}
          <Field label="Title" className="sm:col-span-2" htmlFor={`t-${a?.id ?? 'new'}`}><Input id={`t-${a?.id ?? 'new'}`} name="title" defaultValue={a?.title} required maxLength={160} /></Field>
          <Field label="Kind" htmlFor={`k-${a?.id ?? 'new'}`}>
            <Select id={`k-${a?.id ?? 'new'}`} name="kind" defaultValue={a?.kind ?? 'practice'}>
              {['practice', 'learning', 'reading', 'review', 'assessment', 'workout', 'reflection'].map((k) => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}
            </Select>
          </Field>
          <Field label="Priority" htmlFor={`p-${a?.id ?? 'new'}`}>
            <Select id={`p-${a?.id ?? 'new'}`} name="priority" defaultValue={a?.priority ?? 'medium'}>
              {['low', 'medium', 'high', 'critical'].map((k) => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}
            </Select>
          </Field>
          <Field label="Area" htmlFor={`ar-${a?.id ?? 'new'}`}><Select id={`ar-${a?.id ?? 'new'}`} name="area_id" defaultValue={a?.area_id ?? ''}><option value="">None</option>{areas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Competency" htmlFor={`c-${a?.id ?? 'new'}`}><Select id={`c-${a?.id ?? 'new'}`} name="competency_id" defaultValue={a?.competency_id ?? ''}><option value="">None</option>{competencies.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Supports goal" htmlFor={`g-${a?.id ?? 'new'}`}><Select id={`g-${a?.id ?? 'new'}`} name="goal_id" defaultValue={a?.goal_id ?? ''}><option value="">None</option>{goals.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select></Field>
          <Field label="After (dependency)" htmlFor={`dep-${a?.id ?? 'new'}`}><Select id={`dep-${a?.id ?? 'new'}`} name="depends_on_activity_id" defaultValue={a?.depends_on_activity_id ?? ''}><option value="">None</option>{activities.filter((x) => x.id !== a?.id).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select></Field>
          <Field label="Repeats" htmlFor={`r-${a?.id ?? 'new'}`}>
            <Select id={`r-${a?.id ?? 'new'}`} name="recurrence" value={recurrence} onChange={(e) => setRecurrence(e.target.value as Activity['recurrence'])}>
              <option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Specific days</option><option value="once">Once</option>
            </Select>
          </Field>
          {recurrence === 'weekly' && (
            <fieldset className="sm:col-span-2 lg:col-span-3">
              <legend className="mb-1.5 text-xs font-medium text-text-2">Days</legend>
              <div className="flex flex-wrap gap-1">
                {DAYS.map((d, i) => (
                  <label key={d} className="flex h-8 w-11 cursor-pointer items-center justify-center rounded-md border border-border text-xs has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-fg">
                    <input type="checkbox" name="days[]" value={i} defaultChecked={a?.recurrence_days.includes(i)} className="sr-only" />{d}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {recurrence === 'once' && <Field label="Date" htmlFor={`o-${a?.id ?? 'new'}`}><Input id={`o-${a?.id ?? 'new'}`} type="date" name="one_time_date" defaultValue={a?.one_time_date ?? ''} /></Field>}
          <Field label="Planned minutes" htmlFor={`m-${a?.id ?? 'new'}`}><Input id={`m-${a?.id ?? 'new'}`} type="number" name="planned_minutes" min={1} max={600} defaultValue={a?.planned_minutes ?? 30} required /></Field>
          <Field label="Weekly target (sessions)" htmlFor={`w-${a?.id ?? 'new'}`}><Input id={`w-${a?.id ?? 'new'}`} type="number" name="weekly_target_sessions" min={1} max={21} defaultValue={a?.weekly_target_sessions ?? ''} /></Field>
          <Field label="Preferred start" htmlFor={`ps-${a?.id ?? 'new'}`}><Input id={`ps-${a?.id ?? 'new'}`} type="time" name="preferred_start" defaultValue={a?.preferred_start?.slice(0, 5) ?? ''} /></Field>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_essential" defaultChecked={a?.is_essential} className="size-4 accent-[var(--accent)]" />Essential: keep on minimum viable days</label>
            <Field label="Minimum minutes on a minimum viable day" htmlFor={`mm-${a?.id ?? 'new'}`}><Input id={`mm-${a?.id ?? 'new'}`} type="number" name="minimum_minutes" min={1} max={600} defaultValue={a?.minimum_minutes ?? ''} /></Field>
          </div>
          <Field label="Description" className="sm:col-span-2 lg:col-span-4" htmlFor={`desc-${a?.id ?? 'new'}`}><Textarea id={`desc-${a?.id ?? 'new'}`} name="description" rows={2} defaultValue={a?.description ?? ''} /></Field>
          <div className="flex flex-col gap-2 sm:col-span-2 lg:col-span-4">
            <FormError message={state?.error} />
            {state?.ok && !a && <p role="status" className="text-sm text-good">{state.ok}</p>}
            <div className="flex gap-2"><Button type="submit" size="sm" disabled={pending}>{a ? 'Save changes' : 'Add activity'}</Button>{a && <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>}</div>
          </div>
        </form>
      )}
    </div>
  );
}
