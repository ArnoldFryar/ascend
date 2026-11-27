'use client';

import { useActionState, useState } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { advancePdca, createCorrectiveAction, createPdca, createRca, saveReview, updateCorrectiveAction } from '@/lib/actions/improvement';
import type { Competency, CorrectiveAction } from '@/lib/types';

function Status({ state }: { state: { error?: string; ok?: string } | undefined }) {
  return <><FormError message={state?.error} />{state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}</>;
}
const CompSelect = ({ competencies, id }: { competencies: Competency[]; id: string }) => (
  <Field label="Competency" htmlFor={id}><Select id={id} name="competency_id" defaultValue=""><option value="">None</option>{competencies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
);

export function ActionForm({ competencies, rcas }: { competencies: Competency[]; rcas: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createCorrectiveAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type" htmlFor="ca-k"><Select id="ca-k" name="kind" defaultValue="corrective"><option value="corrective">Corrective</option><option value="preventive">Preventive</option></Select></Field>
        <CompSelect competencies={competencies} id="ca-c" />
      </div>
      <Field label="Performance gap" htmlFor="ca-g"><Textarea id="ca-g" name="performance_gap" rows={2} required /></Field>
      <Field label="Observed problem" htmlFor="ca-o"><Input id="ca-o" name="observed_problem" /></Field>
      <Field label="Root cause (your conclusion)" htmlFor="ca-r"><Input id="ca-r" name="root_cause" /></Field>
      {rcas.length > 0 && <Field label="From analysis" htmlFor="ca-rca"><Select id="ca-rca" name="rca_id" defaultValue=""><option value="">None</option>{rcas.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select></Field>}
      <Field label="Action" htmlFor="ca-a"><Textarea id="ca-a" name="action" rows={2} required /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Responsible" htmlFor="ca-resp"><Input id="ca-resp" name="responsible" defaultValue="Me" /></Field>
        <Field label="Due" htmlFor="ca-d"><Input id="ca-d" name="due_date" type="date" /></Field>
      </div>
      <Field label="Verification criteria" htmlFor="ca-v" hint="How you will know it worked, measurably."><Input id="ca-v" name="verification_criteria" /></Field>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Add action</Button>
    </form>
  );
}

export function ActionStatus({ action: a }: { action: CorrectiveAction }) {
  const [status, setStatus] = useState(a.status);
  const [state, action, pending] = useActionState(updateCorrectiveAction, undefined);
  const verifying = status === 'verified_effective' || status === 'ineffective';
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={a.id} />
      <Field label="Status" htmlFor={`st-${a.id}`}>
        <Select id={`st-${a.id}`} name="status" value={status} onChange={(e) => setStatus(e.target.value as CorrectiveAction['status'])} className="h-8">
          <option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done (not yet verified)</option>
          <option value="verified_effective">Verified effective</option><option value="ineffective">Verified ineffective</option><option value="cancelled">Cancelled</option>
        </Select>
      </Field>
      {verifying && <Field label="What the check showed" htmlFor={`er-${a.id}`} className="min-w-[200px] flex-1"><Input id={`er-${a.id}`} name="effectiveness_review" required className="h-8" /></Field>}
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>Update</Button>
      <div className="w-full"><FormError message={state?.error} /></div>
    </form>
  );
}

export function RcaForm({ competencies }: { competencies: Competency[] }) {
  const [state, action, pending] = useActionState(createRca, undefined);
  return (
    <form action={action} className="space-y-2 border-t border-border pt-4">
      <Field label="Problem" htmlFor="rca-p"><Input id="rca-p" name="problem" required /></Field>
      {[1, 2, 3, 4, 5].map((i) => <Field key={i} label={`Why ${i}`} htmlFor={`why-${i}`}><Input id={`why-${i}`} name={`why_${i}`} required={i === 1} /></Field>)}
      <Field label="Root cause (leave empty if undetermined)" htmlFor="rca-r"><Input id="rca-r" name="root_cause" /></Field>
      <CompSelect competencies={competencies} id="rca-c" />
      <Status state={state} />
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>Save analysis</Button>
    </form>
  );
}

export function PdcaForm({ competencies }: { competencies: Competency[] }) {
  const [state, action, pending] = useActionState(createPdca, undefined);
  return (
    <form action={action} className="space-y-2 border-t border-border pt-4">
      <Field label="New cycle" htmlFor="pd-t"><Input id="pd-t" name="title" required placeholder="Improve speech structure" /></Field>
      <Field label="Plan" htmlFor="pd-p"><Textarea id="pd-p" name="plan" rows={2} placeholder="Hypothesis and the change you will test" /></Field>
      <CompSelect competencies={competencies} id="pd-c" />
      <Status state={state} />
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>Start cycle</Button>
    </form>
  );
}

export function PdcaStep({ id, stage }: { id: string; stage: 'plan' | 'do' | 'check' | 'act' }) {
  const [state, action, pending] = useActionState(advancePdca, undefined);
  const label = { plan: 'Plan notes, then start doing', do: 'What you did', check: 'What the results showed', act: 'Standardize or adjust' }[stage];
  return (
    <form action={action} className="mt-2 flex items-end gap-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="stage" value={stage} />
      <Field label={label} htmlFor={`pdn-${id}`} className="flex-1"><Input id={`pdn-${id}`} name="notes" className="h-8" /></Field>
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>{stage === 'act' ? 'Close' : 'Next'}</Button>
      <FormError message={state?.error} />
    </form>
  );
}

export function ReviewForm() {
  const [state, action, pending] = useActionState(saveReview, undefined);
  return (
    <form action={action} className="space-y-2">
      <Field label="Type" htmlFor="rv-k"><Select id="rv-k" name="kind" defaultValue="weekly"><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="retrospective">Retrospective</option></Select></Field>
      <Field label="Wins" htmlFor="rv-w"><Textarea id="rv-w" name="wins" rows={2} /></Field>
      <Field label="Gaps" htmlFor="rv-g"><Textarea id="rv-g" name="gaps" rows={2} /></Field>
      <Field label="Lessons" htmlFor="rv-l"><Textarea id="rv-l" name="lessons" rows={2} /></Field>
      <Field label="Next focus" htmlFor="rv-n"><Textarea id="rv-n" name="next_focus" rows={2} /></Field>
      <Status state={state} />
      <Button size="sm" type="submit" disabled={pending}>Save review</Button>
    </form>
  );
}
