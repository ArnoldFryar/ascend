'use client';

import { useActionState, useState, useTransition } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { createAssessment, createVersion, deleteResult, recordResult } from '@/lib/actions/assessments';
import type { Area, Competency, Rubric, ScoringMethod } from '@/lib/types';

const KINDS = ['baseline', 'recurring', 'custom', 'timed', 'knowledge', 'practical', 'self', 'external', 'ai_assisted'];
const METHODS: [ScoringMethod, string][] = [['percent', 'Percent (0-100)'], ['points', 'Points out of a maximum'], ['rubric', 'Weighted rubric'], ['raw_higher_better', 'Raw value, higher is better'], ['raw_lower_better', 'Raw value, lower is better']];

interface Template { key: string; name: string; methodology: string; difficulty: number; seconds: number | null; rubric: string }

export function NewAssessmentForm({ competencies, areas, templates }: { competencies: Competency[]; areas: Area[]; templates: Template[] }) {
  const [state, action, pending] = useActionState(createAssessment, undefined);
  const [t, setT] = useState<Template | null>(null);
  const [method, setMethod] = useState<ScoringMethod>('percent');
  const [formKey, setFormKey] = useState(0);
  const pick = (key: string) => { const x = templates.find((y) => y.key === key) ?? null; setT(x); if (x) setMethod('rubric'); setFormKey((k) => k + 1); };
  return (
    <div className="space-y-3">
      <Field label="Start from a standard benchmark (optional)" htmlFor="tpl">
        <Select id="tpl" defaultValue="" onChange={(e) => pick(e.target.value)}><option value="">Blank</option>{templates.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</Select>
      </Field>
      <form key={formKey} action={action} className="space-y-3">
        <Field label="Name" htmlFor="as-name"><Input id="as-name" name="name" required maxLength={160} defaultValue={t?.name} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Type" htmlFor="as-kind"><Select id="as-kind" name="kind" defaultValue={t ? 'recurring' : 'baseline'}>{KINDS.map((k) => <option key={k} value={k}>{k.replace('_', ' ')}</option>)}</Select></Field>
          <Field label="Scoring" htmlFor="as-method"><Select id="as-method" name="scoring_method" value={method} onChange={(e) => setMethod(e.target.value as ScoringMethod)}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Competency" htmlFor="as-comp"><Select id="as-comp" name="competency_id" defaultValue=""><option value="">None</option>{competencies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Area" htmlFor="as-area"><Select id="as-area" name="area_id" defaultValue=""><option value="">None</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        </div>
        <Field label="Methodology" htmlFor="as-meth" hint="How it is administered and scored. Recorded with every result."><Textarea id="as-meth" name="methodology" rows={3} required minLength={10} defaultValue={t?.methodology} /></Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Difficulty 1-5" htmlFor="as-diff"><Input id="as-diff" name="difficulty" type="number" min={1} max={5} defaultValue={t?.difficulty ?? 3} required /></Field>
          <Field label="Time limit (s)" htmlFor="as-tl"><Input id="as-tl" name="time_limit_seconds" type="number" min={1} defaultValue={t?.seconds ?? ''} /></Field>
          <Field label="Repeat (days)" htmlFor="as-rep"><Input id="as-rep" name="recurrence_days" type="number" min={1} max={365} defaultValue={30} /></Field>
        </div>
        {method === 'points' && <Field label="Maximum points" htmlFor="as-max"><Input id="as-max" name="max_score" type="number" step="any" min={0} required /></Field>}
        {(method === 'raw_higher_better' || method === 'raw_lower_better') && <Field label="Unit" htmlFor="as-unit"><Input id="as-unit" name="unit" placeholder="fillers/min" /></Field>}
        {method === 'rubric' && <Field label="Rubric criteria" htmlFor="as-rub" hint="One per line: name | weight | max points. Weight and max default to 1 and 4."><Textarea id="as-rub" name="rubric" rows={4} defaultValue={t?.rubric} required /></Field>}
        <Field label="Instructions" htmlFor="as-ins"><Textarea id="as-ins" name="instructions" rows={2} /></Field>
        <FormError message={state?.error} />
        {state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}
        <Button size="sm" type="submit" disabled={pending}>Create assessment</Button>
      </form>
    </div>
  );
}

export function ResultForm({ assessmentId, versionId, method, maxScore, rubric, unit, timeLimit }: { assessmentId: string; versionId: string; method: ScoringMethod; maxScore: number | null; rubric: Rubric[]; unit: string | null; timeLimit: number | null }) {
  const [state, action, pending] = useActionState(recordResult, undefined);
  const [evaluator, setEvaluator] = useState('self');
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="assessment_id" value={assessmentId} /><input type="hidden" name="version_id" value={versionId} />
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-text-2">Purpose</legend>
        <div className="grid grid-cols-2 gap-1.5 text-sm">
          <label className="cursor-pointer rounded-md border border-border px-3 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft"><input type="radio" name="purpose" value="benchmark" defaultChecked className="sr-only" /><span className="font-medium">Benchmark</span><span className="block text-[11px] text-text-3">Standard conditions; counts in trends</span></label>
          <label className="cursor-pointer rounded-md border border-border px-3 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft"><input type="radio" name="purpose" value="practice" className="sr-only" /><span className="font-medium">Practice</span><span className="block text-[11px] text-text-3">Stored, kept out of trends</span></label>
        </div>
      </fieldset>
      {method === 'rubric' ? (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-text-2">Rubric scores</legend>
          {rubric.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2">
              <span className="text-sm">{r.criterion}{Number(r.weight) !== 1 && <span className="text-xs text-text-3"> ×{Number(r.weight)}</span>}</span>
              <div className="flex gap-1">
                {Array.from({ length: r.max_points + 1 }, (_, n) => (
                  <label key={n} className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-border text-xs has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-fg">
                    <input type="radio" name={`rubric_${r.id}`} value={n} required className="sr-only" />{n}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      ) : (
        <Field label={method === 'percent' ? 'Score (0-100)' : method === 'points' ? `Points (out of ${maxScore})` : `Value${unit ? ` (${unit})` : ''}`} htmlFor={`rs-${versionId}`}>
          <Input id={`rs-${versionId}`} name="raw_score" type="number" step="any" required />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Evaluator" htmlFor={`ev-${versionId}`}><Select id={`ev-${versionId}`} name="evaluator" value={evaluator} onChange={(e) => setEvaluator(e.target.value)}><option value="self">Self</option><option value="external">External evaluator</option><option value="ai">AI-assisted</option><option value="automated">Automated (objective)</option></Select></Field>
        <Field label="Confidence" htmlFor={`cf-${versionId}`}><Select id={`cf-${versionId}`} name="confidence" defaultValue="medium"><option value="high" disabled={evaluator === 'self' || evaluator === 'ai'}>High</option><option value="medium">Medium</option><option value="low">Low</option></Select></Field>
      </div>
      {evaluator === 'external' && <Field label="Evaluator name or role" htmlFor={`en-${versionId}`}><Input id={`en-${versionId}`} name="evaluator_name" /></Field>}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date taken" htmlFor={`dt-${versionId}`}><Input id={`dt-${versionId}`} name="taken_at" type="date" /></Field>
        <Field label={`Duration (s)${timeLimit ? `, limit ${timeLimit}` : ''}`} htmlFor={`du-${versionId}`}><Input id={`du-${versionId}`} name="duration_seconds" type="number" min={0} /></Field>
      </div>
      <Field label="Testing conditions" htmlFor={`tc-${versionId}`} hint="Anything non-standard: tired, interrupted, notes allowed, different prompt bank."><Input id={`tc-${versionId}`} name="testing_conditions" /></Field>
      <Field label="Limitations" htmlFor={`li-${versionId}`}><Input id={`li-${versionId}`} name="limitations" /></Field>
      <Field label="Feedback" htmlFor={`fb-${versionId}`}><Textarea id={`fb-${versionId}`} name="feedback" rows={2} /></Field>
      <Field label="Improvement recommendations" htmlFor={`rc-${versionId}`}><Textarea id={`rc-${versionId}`} name="recommendations" rows={2} /></Field>
      <FormError message={state?.error} />
      {state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}
      <Button size="sm" type="submit" disabled={pending}>Record result</Button>
    </form>
  );
}

export function VersionForm({ assessmentId, current }: { assessmentId: string; current: { methodology: string; difficulty: number; time_limit_seconds: number | null; max_score: number | null; rubric: string } }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createVersion, undefined);
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Create new version</Button>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="assessment_id" value={assessmentId} />
      <Field label="Methodology" htmlFor="nv-m"><Textarea id="nv-m" name="methodology" rows={3} required defaultValue={current.methodology} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Difficulty" htmlFor="nv-d"><Input id="nv-d" name="difficulty" type="number" min={1} max={5} defaultValue={current.difficulty} /></Field>
        <Field label="Time limit (s)" htmlFor="nv-t"><Input id="nv-t" name="time_limit_seconds" type="number" defaultValue={current.time_limit_seconds ?? ''} /></Field>
        <Field label="Max points" htmlFor="nv-x"><Input id="nv-x" name="max_score" type="number" step="any" defaultValue={current.max_score ?? ''} /></Field>
      </div>
      <Field label="Rubric (name | weight | max)" htmlFor="nv-r"><Textarea id="nv-r" name="rubric" rows={3} defaultValue={current.rubric} /></Field>
      <FormError message={state?.error} />
      {state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={pending}>Create version</Button><Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

export function DeleteResult({ id, assessmentId }: { id: string; assessmentId: string }) {
  const [, start] = useTransition();
  return <button className="text-[11px] text-text-3 hover:text-risk" onClick={() => { if (confirm('Delete this result?')) start(() => deleteResult(id, assessmentId)); }}>Delete</button>;
}
