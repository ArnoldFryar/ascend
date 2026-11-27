'use client';

import { useActionState, useRef, useState } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { completeOnboarding } from '@/lib/actions/onboarding';
import { cn } from '@/lib/utils';

const STEPS = ['Vision', 'Focus', 'Capacity', 'Goals', 'Baselines'] as const;
const METHODS = ['Deliberate practice', 'Video courses', 'Reading', 'Spaced repetition', 'Coaching', 'Teaching others', 'Projects'];
const APPS = ['Verbal Edge', 'STAGE Academy', 'Toastmasters', 'Vitruvian Trainer+', 'Anki', 'Notion', 'Google Calendar'];
const BASELINE_AREAS = ['communication', 'memory', 'vocabulary', 'cognitive', 'leadership'];

export function OnboardingWizard({ areas, displayName }: { areas: { slug: string; name: string }[]; displayName: string }) {
  const [step, setStep] = useState(0);
  const [state, action, pending] = useActionState(completeOnboarding, undefined);
  const tzRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string[]>(['communication', 'leadership', 'memory']);

  const toggleArea = (slug: string) => setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  const chosen = areas.filter((a) => selected.includes(a.slug)).sort((a, b) => selected.indexOf(a.slug) - selected.indexOf(b.slug));

  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-2xl px-5 py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-text-3">ASCEND setup</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Build your development system</h1>
        <p className="mt-1 text-sm text-text-2">About five minutes. Nothing here assigns you a score; levels come later, from evidence.</p>

        <ol className="mt-6 grid grid-cols-5 gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s}>
              <div className={cn('h-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-3')} />
              <p className={cn('mt-1.5 text-[11px]', i === step ? 'font-medium text-text' : 'text-text-3')}>{s}</p>
            </li>
          ))}
        </ol>

        <form action={action} onSubmit={() => { try { if (tzRef.current) tzRef.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* keep default */ } }} className="mt-8 rounded-xl border border-border bg-surface p-6">
          <input ref={tzRef} type="hidden" name="timezone" defaultValue="America/New_York" />
          {selected.map((s) => <input key={s} type="hidden" name="areas[]" value={s} />)}

          <fieldset className={cn('space-y-5', step !== 0 && 'hidden')}>
            <legend className="mb-2 text-lg font-semibold">What are you trying to become?</legend>
            <Field label="Name" htmlFor="display_name"><Input id="display_name" name="display_name" defaultValue={displayName} /></Field>
            <Field label="Personal development vision" htmlFor="vision" hint="A few sentences. The coach uses this only if you allow it in Settings.">
              <Textarea id="vision" name="vision" rows={4} placeholder="In three years I lead a multi-site operation, communicate with executive clarity under pressure, and…" />
            </Field>
            <Field label="Current priorities" htmlFor="priorities"><Textarea id="priorities" name="priorities" rows={2} /></Field>
          </fieldset>

          <fieldset className={cn('space-y-4', step !== 1 && 'hidden')}>
            <legend className="mb-2 text-lg font-semibold">Primary development areas</legend>
            <p className="text-sm text-text-2">Select in order of priority. The first three get daily practice.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {areas.map((a) => {
                const idx = selected.indexOf(a.slug);
                return (
                  <button type="button" key={a.slug} onClick={() => toggleArea(a.slug)} aria-pressed={idx >= 0}
                    className={cn('flex h-11 items-center justify-between rounded-lg border px-3 text-left text-sm', idx >= 0 ? 'border-accent bg-accent-soft text-text' : 'border-border hover:bg-surface-2')}>
                    {a.name}
                    {idx >= 0 && <span className="num flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-fg">{idx + 1}</span>}
                  </button>
                );
              })}
            </div>
            <Field label="Add your own area (optional)" htmlFor="custom_area"><Input id="custom_area" name="custom_area" placeholder="e.g. Supply chain strategy" /></Field>
          </fieldset>

          <fieldset className={cn('space-y-5', step !== 2 && 'hidden')}>
            <legend className="mb-2 text-lg font-semibold">Capacity and methods</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Daily training time (minutes)" htmlFor="daily_minutes" hint="A realistic normal day, not your best day."><Input id="daily_minutes" name="daily_minutes" type="number" min={10} max={600} defaultValue={60} required /></Field>
              <Field label="Weekly capacity (minutes)" htmlFor="weekly_minutes"><Input id="weekly_minutes" name="weekly_minutes" type="number" min={30} max={5000} defaultValue={300} required /></Field>
            </div>
            <CheckGroup label="Preferred learning methods" name="methods[]" options={METHODS} />
            <CheckGroup label="Applications you already use" name="apps[]" options={APPS} />
            <Field label="Courses in progress (one per line)" htmlFor="courses"><Textarea id="courses" name="courses" rows={3} placeholder={'WGU C950 Data Structures II\nASCM CSCP'} /></Field>
          </fieldset>

          <fieldset className={cn('space-y-6', step !== 3 && 'hidden')}>
            <legend className="mb-2 text-lg font-semibold">Initial 90-day goals</legend>
            <p className="text-sm text-text-2">Optional. Each gets 30, 60, and 90-day checkpoints. Add numeric targets later to measure status.</p>
            {[1, 2, 3].map((k) => (
              <div key={k} className="grid gap-3 border-t border-border pt-4 first-of-type:border-0 first-of-type:pt-0 sm:grid-cols-[1fr_180px]">
                <Field label={`Goal ${k}`} htmlFor={`goal_${k}`}><Input id={`goal_${k}`} name={`goal_${k}`} placeholder={k === 1 ? 'Deliver a 3-minute executive briefing without notes' : ''} /></Field>
                <Field label="Area" htmlFor={`goal_${k}_area`}>
                  <Select id={`goal_${k}_area`} name={`goal_${k}_area`} defaultValue={chosen[k - 1]?.slug ?? ''}>
                    <option value="">None</option>
                    {chosen.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
                  </Select>
                </Field>
                <Field label="Success criteria" htmlFor={`goal_${k}_criteria`} className="sm:col-span-2"><Input id={`goal_${k}_criteria`} name={`goal_${k}_criteria`} placeholder="How you will know it is done" /></Field>
              </div>
            ))}
          </fieldset>

          <fieldset className={cn('space-y-4', step !== 4 && 'hidden')}>
            <legend className="mb-2 text-lg font-semibold">Baseline assessments</legend>
            <p className="text-sm text-text-2">Improvement can only be measured against a baseline. Create the assessments now and take them whenever you are ready; you can skip all of them.</p>
            <div className="space-y-2">
              {chosen.filter((a) => BASELINE_AREAS.includes(a.slug)).map((a) => (
                <label key={a.slug} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
                  <input type="checkbox" name="baseline[]" value={a.slug} defaultChecked className="size-4 accent-[var(--accent)]" />
                  {a.name} baseline
                </label>
              ))}
              {chosen.filter((a) => BASELINE_AREAS.includes(a.slug)).length === 0 && <p className="text-sm text-text-3">No standard baselines for the areas you chose. Create custom ones in the Assessment Center.</p>}
            </div>
          </fieldset>

          <FormError message={state?.error} />
          <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
            <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</Button>
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={step === 1 && selected.length === 0}>Continue</Button>
            ) : (
              <Button type="submit" disabled={pending}>{pending ? 'Building your plan…' : 'Create my plan'}</Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function CheckGroup({ label, name, options }: { label: string; name: string; options: string[] }) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-text-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o} className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="checkbox" name={name} value={o} className="size-3.5 accent-[var(--accent)]" />{o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
