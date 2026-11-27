'use client';

import { useActionState, useState, useTransition } from 'react';
import { Button, Field, FormError, Input, Select, Textarea } from '@/components/ui';
import { addCriterion, addEvidence, addPrerequisite, deleteCriterion, recordLevel, saveCompetency } from '@/lib/actions/competencies';
import type { Area, Competency, Criterion, Evidence } from '@/lib/types';
import { LEVEL_LABELS } from '@/lib/utils';

function Ok({ msg }: { msg?: string }) { return msg ? <p role="status" className="text-sm text-good">{msg}</p> : null; }

export function CompetencyForm({ competency: c, areas, competencies }: { competency?: Competency; areas: Area[]; competencies: Competency[] }) {
  const [state, action, pending] = useActionState(saveCompetency, undefined);
  const k = c?.id ?? 'new';
  return (
    <form action={action} className="space-y-3">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Name" htmlFor={`n-${k}`}><Input id={`n-${k}`} name="name" required maxLength={120} defaultValue={c?.name} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Area" htmlFor={`a-${k}`}><Select id={`a-${k}`} name="area_id" defaultValue={c?.area_id ?? ''}><option value="">None</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        <Field label="Parent (subskill of)" htmlFor={`p-${k}`}><Select id={`p-${k}`} name="parent_id" defaultValue={c?.parent_id ?? ''}><option value="">None</option>{competencies.filter((x) => x.id !== c?.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Target level" htmlFor={`t-${k}`}><Select id={`t-${k}`} name="target_level" defaultValue={String(c?.target_level ?? 3)}>{LEVEL_LABELS.map((l, i) => <option key={l} value={i + 1}>L{i + 1} {l}</option>)}</Select></Field>
        <Field label="Priority" htmlFor={`pr-${k}`}><Select id={`pr-${k}`} name="priority" defaultValue={c?.priority ?? 'medium'}>{['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{p}</option>)}</Select></Field>
      </div>
      <Field label="Required skills (comma separated)" htmlFor={`rs-${k}`}><Input id={`rs-${k}`} name="required_skills" defaultValue={c?.required_skills.join(', ')} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Reassess every (days)" htmlFor={`i-${k}`}><Input id={`i-${k}`} name="assessment_interval_days" type="number" min={1} max={365} defaultValue={c?.assessment_interval_days ?? 30} /></Field>
        <Field label="Next assessment" htmlFor={`na-${k}`}><Input id={`na-${k}`} name="next_assessment_due" type="date" defaultValue={c?.next_assessment_due ?? ''} /></Field>
      </div>
      <Field label="Description" htmlFor={`d-${k}`}><Textarea id={`d-${k}`} name="description" rows={2} defaultValue={c?.description ?? ''} /></Field>
      <FormError message={state?.error} /><Ok msg={state?.ok} />
      <Button size="sm" type="submit" disabled={pending}>{c ? 'Save' : 'Add competency'}</Button>
    </form>
  );
}

export function CriterionForm({ competencyId, level }: { competencyId: string; level: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addCriterion, undefined);
  if (!open) return <Button size="sm" variant="link" className="h-auto" onClick={() => setOpen(true)}>Add L{level} criterion</Button>;
  return (
    <form action={action} className="mt-2 space-y-2 rounded-md bg-surface-2 p-3">
      <input type="hidden" name="competency_id" value={competencyId} /><input type="hidden" name="level" value={level} />
      <Field label="Criterion (observable)" htmlFor={`cr-${level}`}><Input id={`cr-${level}`} name="description" required placeholder="Delivers a 2-minute structured answer with fewer than 6 fillers per minute" /></Field>
      <Field label="Evidence required" htmlFor={`er-${level}`}><Input id={`er-${level}`} name="evidence_required" placeholder="Two benchmark recordings scored ≥ 3 on structure" /></Field>
      <FormError message={state?.error} />
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={pending}>Add</Button><Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

export function DeleteCriterion({ id, competencyId }: { id: string; competencyId: string }) {
  const [, start] = useTransition();
  return <button className="text-[11px] text-text-3 hover:text-risk" onClick={() => { if (confirm('Delete this criterion? Linked evidence is kept.')) start(() => deleteCriterion(id, competencyId)); }}>Remove</button>;
}

export function EvidenceForm({ competencyId, criteria, results }: { competencyId: string; criteria: Criterion[]; results: { id: string; label: string }[] }) {
  const [kind, setKind] = useState('assessment_result');
  const [state, action, pending] = useActionState(addEvidence, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="competency_id" value={competencyId} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type" htmlFor="ev-kind">
          <Select id="ev-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="assessment_result">Assessment result</option><option value="external_evaluation">External evaluation</option>
            <option value="recording">Recording</option><option value="document">Document or work product</option><option value="observation">Observation</option>
          </Select>
        </Field>
        <Field label="Supports criterion" htmlFor="ev-crit"><Select id="ev-crit" name="criterion_id" defaultValue=""><option value="">General</option>{criteria.map((c) => <option key={c.id} value={c.id}>L{c.level}: {c.description.slice(0, 50)}</option>)}</Select></Field>
      </div>
      {kind === 'assessment_result' && (
        <Field label="Result" htmlFor="ev-res"><Select id="ev-res" name="assessment_result_id" defaultValue="">{results.length ? <option value="">Choose…</option> : <option value="">No results yet</option>}{results.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select></Field>
      )}
      <Field label="Title" htmlFor="ev-title"><Input id="ev-title" name="title" required maxLength={200} /></Field>
      <Field label="What it demonstrates" htmlFor="ev-desc"><Textarea id="ev-desc" name="description" rows={2} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Link (optional)" htmlFor="ev-url"><Input id="ev-url" name="url" type="url" placeholder="https://" /></Field>
        <Field label="Observed on" htmlFor="ev-date"><Input id="ev-date" name="observed_at" type="date" /></Field>
      </div>
      <FormError message={state?.error} /><Ok msg={state?.ok} />
      <Button size="sm" type="submit" disabled={pending}>Add evidence</Button>
    </form>
  );
}

export function LevelForm({ competency: c, criteria, evidence }: { competency: Competency; criteria: Criterion[]; evidence: Evidence[] }) {
  const [level, setLevel] = useState<string>(String(Math.min((c.current_level ?? 0) + 1, 5)));
  const [state, action, pending] = useActionState(recordLevel, undefined);
  const lv = level === 'none' ? null : Number(level);
  const needed = lv != null && lv > (c.current_level ?? 0) ? criteria.filter((x) => x.level === lv) : [];
  const covered = (id: string) => evidence.some((e) => e.criterion_id === id);
  const ready = lv == null || lv <= (c.current_level ?? 0) || (needed.length > 0 && needed.every((x) => covered(x.id)));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="competency_id" value={c.id} />
      <Field label="Level" htmlFor="lv-to">
        <Select id="lv-to" name="to_level" value={level} onChange={(e) => setLevel(e.target.value)}>
          {LEVEL_LABELS.map((l, i) => <option key={l} value={i + 1}>L{i + 1} {l}</option>)}
          <option value="none">Not assessed (reset)</option>
        </Select>
      </Field>
      {lv != null && lv > (c.current_level ?? 0) && (
        <div className="rounded-md bg-surface-2 p-3 text-xs">
          <p className="mb-1.5 font-medium text-text-2">Level {lv} criteria</p>
          {needed.length === 0 ? <p className="text-warn">No criteria are defined for level {lv}. Add them first.</p> : (
            <ul className="space-y-1">{needed.map((x) => <li key={x.id} className={covered(x.id) ? 'text-good' : 'text-risk'}>{covered(x.id) ? '✓' : '✕'} {x.description}</li>)}</ul>
          )}
        </div>
      )}
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-text-2">Evidence cited</legend>
        <div className="max-h-40 space-y-1 overflow-y-auto">
          {evidence.map((e) => (
            <label key={e.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="evidence[]" value={e.id} defaultChecked={!!e.criterion_id && needed.some((x) => x.id === e.criterion_id)} className="mt-0.5 size-4 accent-[var(--accent)]" />
              <span>{e.title} <span className="text-xs text-text-3">· {e.kind.replace('_', ' ')}</span></span>
            </label>
          ))}
          {evidence.length === 0 && <p className="text-xs text-text-3">No evidence yet.</p>}
        </div>
      </fieldset>
      <Field label="Rationale" htmlFor="lv-why"><Textarea id="lv-why" name="rationale" rows={3} required minLength={10} placeholder="What the evidence shows, against which criteria." /></Field>
      <FormError message={state?.error} /><Ok msg={state?.ok} />
      <Button size="sm" type="submit" disabled={pending || !ready}>Record level</Button>
      {!ready && <p className="text-[11px] text-text-3">Every criterion for the new level needs evidence. The database enforces this too.</p>}
    </form>
  );
}

export function PrerequisiteForm({ competencyId, competencies }: { competencyId: string; competencies: Competency[] }) {
  const [state, action, pending] = useActionState(addPrerequisite, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="competency_id" value={competencyId} />
      <Field label="Requires" htmlFor="pq" className="flex-1"><Select id="pq" name="prerequisite_id" required defaultValue="">{<option value="">Choose…</option>}{competencies.filter((x) => x.id !== competencyId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
      <Field label="At level" htmlFor="pql"><Select id="pql" name="min_level" defaultValue="3">{[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>L{l}</option>)}</Select></Field>
      <Button size="sm" variant="secondary" type="submit" disabled={pending}>Add</Button>
      <div className="w-full"><FormError message={state?.error} /></div>
    </form>
  );
}
