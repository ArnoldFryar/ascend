'use client';

import { ArrowDown, ArrowUp, CalendarClock, Check, ChevronDown, GripVertical, Pause, Play, SkipForward } from 'lucide-react';
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Badge, Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { addAdHocSession, logSession, quickComplete, reorderSessions, rescheduleSession, saveDayPlan, startSession, stopSession } from '@/lib/actions/training';
import { addDays, formatDate } from '@/lib/dates';
import type { RecommendedItem } from '@/lib/engine/recommend';
import type { Area, Competency, DayPlan, Session } from '@/lib/types';
import { cn, minutesLabel } from '@/lib/utils';

type Item = RecommendedItem & { session: Session };

export function PlanList({ today, included, deferred, done }: { today: string; included: Item[]; deferred: Item[]; done: Session[] }) {
  const ids = included.map((i) => i.sessionId);
  const [order, setOrder] = useState(ids);
  const [source, setSource] = useState(ids.join());
  if (source !== ids.join()) { setSource(ids.join()); setOrder(ids); } // server data changed: adopt it
  const [dragging, setDragging] = useState<string | null>(null);
  const [, start] = useTransition();
  const byId = new Map(included.map((i) => [i.sessionId, i]));

  const commit = (next: string[]) => { setOrder(next); start(() => reorderSessions(next)); };
  const move = (id: string, dir: -1 | 1) => {
    const i = order.indexOf(id); const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order]; [next[i], next[j]] = [next[j]!, next[i]!]; commit(next);
  };

  if (!included.length && !deferred.length && !done.length) {
    return <p className="rounded-lg border border-dashed border-border-strong p-5 text-sm text-text-2">Nothing scheduled today. Add activities on the Training Board, or log an unplanned session.</p>;
  }

  return (
    <div className="space-y-5">
      {included.length > 0 && (
        <ol className="space-y-2" aria-label="Planned sessions">
          {order.map((id, idx) => {
            const item = byId.get(id); if (!item) return null;
            return (
              <li key={id}
                draggable
                onDragStart={() => setDragging(id)}
                onDragOver={(e) => { e.preventDefault(); if (!dragging || dragging === id) return; const next = order.filter((x) => x !== dragging); next.splice(next.indexOf(id) + (order.indexOf(dragging) < idx ? 1 : 0), 0, dragging); setOrder(next); }}
                onDragEnd={() => { setDragging(null); commit(order); }}
                className={cn('rounded-lg border border-border bg-surface', dragging === id && 'opacity-60')}>
                <SessionRow item={item} today={today} onUp={() => move(id, -1)} onDown={() => move(id, 1)} first={idx === 0} last={idx === order.length - 1} />
              </li>
            );
          })}
        </ol>
      )}
      {done.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-text-3">Completed today</p>
          <ul className="space-y-1">
            {done.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2 text-sm">
                <span className="flex items-center gap-2"><Check className="size-4 text-good" aria-hidden />{s.title}{s.status === 'partial' && <Badge tone="warn">Partial</Badge>}</span>
                <span className="num text-text-3">{s.actual_minutes != null ? minutesLabel(s.actual_minutes) : 'time not logged'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {deferred.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-text-3"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />Not in today&apos;s plan ({deferred.length})</summary>
          <ul className="mt-2 space-y-2">
            {deferred.map((item) => (
              <li key={item.sessionId} className="rounded-lg border border-dashed border-border-strong">
                <SessionRow item={item} today={today} muted />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SessionRow({ item, today, muted, onUp, onDown, first, last }: { item: Item; today: string; muted?: boolean; onUp?: () => void; onDown?: () => void; first?: boolean; last?: boolean }) {
  const s = item.session;
  const [open, setOpen] = useState<'log' | 'move' | null>(null);
  const [pending, start] = useTransition();
  const running = s.status === 'in_progress' && s.started_at;

  return (
    <div className="p-3">
      <div className="flex items-start gap-2">
        {!muted && <GripVertical className="mt-0.5 hidden size-4 shrink-0 cursor-grab text-text-3 sm:block" aria-hidden />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={cn('text-sm font-medium', muted && 'text-text-2')}>{s.title}</p>
            <span className="num text-xs text-text-3">{minutesLabel(item.minutes)}</span>
            {item.essential && <Badge tone="accent">Essential</Badge>}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-text-3">{muted && item.excludedReason ? <span className="text-text-2">{item.excludedReason} </span> : null}{item.reasons.filter((r) => !r.startsWith('Essential')).join(' ')}</p>
        </div>
        {!muted && onUp && (
          <div className="flex flex-col">
            <button onClick={onUp} disabled={first} className="rounded p-0.5 text-text-3 hover:text-text disabled:opacity-30" aria-label={`Move ${s.title} up`}><ArrowUp className="size-3.5" /></button>
            <button onClick={onDown} disabled={last} className="rounded p-0.5 text-text-3 hover:text-text disabled:opacity-30" aria-label={`Move ${s.title} down`}><ArrowDown className="size-3.5" /></button>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {running ? <Timer sessionId={s.id} startedAt={s.started_at!} /> : (
          <Button size="sm" variant="secondary" onClick={() => start(() => startSession(s.id))} disabled={pending}><Play />Start</Button>
        )}
        <Button size="sm" onClick={() => start(() => quickComplete(s.id))} disabled={pending} aria-label={`Mark ${s.title} done as planned`}><Check />Done{s.planned_minutes ? ` (${minutesLabel(s.planned_minutes)})` : ''}</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(open === 'log' ? null : 'log')} aria-expanded={open === 'log'}>Log details</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(open === 'move' ? null : 'move')} aria-expanded={open === 'move'}><CalendarClock />Reschedule</Button>
      </div>
      {open === 'log' && <LogForm session={s} onDone={() => setOpen(null)} />}
      {open === 'move' && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-md bg-surface-2 p-3">
          <Button size="sm" variant="secondary" onClick={() => start(() => rescheduleSession(s.id, addDays(today, 1)))}>Tomorrow</Button>
          <form action={(fd) => start(() => rescheduleSession(s.id, String(fd.get('date'))))} className="flex items-end gap-2">
            <Field label="Or pick a date" htmlFor={`d-${s.id}`}><Input id={`d-${s.id}`} type="date" name="date" min={addDays(today, 1)} required className="h-8" /></Field>
            <Button size="sm" variant="secondary" type="submit">Move</Button>
          </form>
        </div>
      )}
    </div>
  );
}

function Timer({ sessionId, startedAt }: { sessionId: string; startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const secs = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const mm = String(Math.floor(secs / 60)).padStart(2, '0'); const ss = String(secs % 60).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-2">
      <span className="num rounded-md bg-accent-soft px-2 py-1 font-mono text-sm text-accent" role="timer" aria-live="off">{mm}:{ss}</span>
      <Button size="sm" variant="secondary" onClick={() => start(() => stopSession(sessionId, secs))} disabled={pending}><Pause />Stop &amp; log</Button>
    </span>
  );
}

function Rating({ name, label, defaultValue }: { name: string; label: string; defaultValue: number | null }) {
  return (
    <fieldset>
      <legend className="mb-1 text-[11px] font-medium text-text-2">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-border text-xs has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-fg">
            <input type="radio" name={name} value={n} defaultChecked={defaultValue === n} className="sr-only" />{n}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LogForm({ session: s, onDone }: { session: Session; onDone: () => void }) {
  const [state, action, pending] = useActionState(logSession, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) onDone(); }, [state, onDone]);
  return (
    <form ref={ref} action={action} className="mt-3 space-y-3 rounded-md bg-surface-2 p-3">
      <input type="hidden" name="id" value={s.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Outcome" htmlFor={`st-${s.id}`}>
          <Select id={`st-${s.id}`} name="status" defaultValue="completed">
            <option value="completed">Completed</option><option value="partial">Partial</option><option value="skipped">Skipped</option>
          </Select>
        </Field>
        <Field label="Actual minutes" htmlFor={`am-${s.id}`}><Input id={`am-${s.id}`} name="actual_minutes" type="number" min={0} max={1440} defaultValue={s.actual_minutes ?? s.planned_minutes ?? ''} /></Field>
      </div>
      <div className="flex flex-wrap gap-4">
        <Rating name="quality" label="Quality" defaultValue={s.quality} />
        <Rating name="difficulty" label="Difficulty" defaultValue={s.difficulty} />
        <Rating name="focus" label="Focus" defaultValue={s.focus} />
      </div>
      <Field label="Notes" htmlFor={`n-${s.id}`}><Textarea id={`n-${s.id}`} name="notes" rows={2} defaultValue={s.notes ?? ''} /></Field>
      <Field label="Evidence link (optional)" htmlFor={`e-${s.id}`}><Input id={`e-${s.id}`} name="evidence_url" type="url" defaultValue={s.evidence_url ?? ''} placeholder="https://" /></Field>
      <FormError message={state?.error} />
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={pending}>Save</Button><Button size="sm" variant="ghost" type="button" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

export function MissedList({ sessions, today }: { sessions: Session[]; today: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <ul className="divide-y divide-border">
      {sessions.map((s) => (
        <li key={s.id} className="py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><span className="num mr-2 text-text-3">{formatDate(s.scheduled_date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>{s.title}</p>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === s.id ? null : s.id)}>I did it</Button>
              <Button size="sm" variant="ghost" onClick={() => start(() => rescheduleSession(s.id, today))}><CalendarClock />Do today</Button>
              <form action={async (fd) => { await logSession(undefined, fd); }}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value="skipped" /><Button size="sm" variant="ghost" type="submit"><SkipForward />Skipped</Button></form>
            </div>
          </div>
          {openId === s.id && <LogForm session={s} onDone={() => setOpenId(null)} />}
        </li>
      ))}
    </ul>
  );
}

const MODES = [
  { value: 'standard', label: 'Standard', hint: 'Full plan' },
  { value: 'minimum_viable', label: 'Minimum', hint: 'Essentials only' },
  { value: 'recovery', label: 'Recovery', hint: 'Light, up to 30m' },
  { value: 'rest', label: 'Rest', hint: 'Nothing planned' },
] as const;

export function CheckIn({ today, plan, defaultMinutes }: { today: string; plan: DayPlan | null; defaultMinutes: number }) {
  const [state, action, pending] = useActionState(saveDayPlan, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="date" value={today} />
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-text-2">Mode</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {MODES.map((m) => (
            <label key={m.value} className="cursor-pointer rounded-md border border-border px-2.5 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" name="mode" value={m.value} defaultChecked={(plan?.mode ?? 'standard') === m.value} className="sr-only" />
              <span className="block text-sm font-medium">{m.label}</span><span className="block text-[11px] text-text-3">{m.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Rating name="energy" label="Energy (1 low, 5 high)" defaultValue={plan?.energy ?? null} />
      <Field label="Time available today (minutes)" htmlFor="available_minutes"><Input id="available_minutes" name="available_minutes" type="number" min={0} max={1440} defaultValue={plan?.available_minutes ?? defaultMinutes} /></Field>
      <FormError message={state?.error} />
      <Button type="submit" size="sm" disabled={pending} className="w-full">{state?.ok && !pending ? 'Saved' : 'Update plan'}</Button>
    </form>
  );
}

export function AdHocForm({ today, areas, competencies }: { today: string; areas: Area[]; competencies: Competency[] }) {
  const [state, action, pending] = useActionState(addAdHocSession, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="date" value={today} />
      <Field label="What" htmlFor="adhoc-title"><Input id="adhoc-title" name="title" required maxLength={160} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Area" htmlFor="adhoc-area"><Select id="adhoc-area" name="area_id" defaultValue=""><option value="">None</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        <Field label="Minutes" htmlFor="adhoc-min"><Input id="adhoc-min" name="planned_minutes" type="number" min={1} max={600} /></Field>
      </div>
      <Field label="Competency" htmlFor="adhoc-comp"><Select id="adhoc-comp" name="competency_id" defaultValue=""><option value="">None</option>{competencies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <FormError message={state?.error} />
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>Add</Button>
    </form>
  );
}
