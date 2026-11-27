'use server';

import { revalidatePath } from 'next/cache';
import { todayIn } from '../dates';
import { parseSessionCsv } from '../integrations/csv';
import { planVerbalEdgeImport, VE_LIMITATIONS, VerbalEdgeFormatError } from '../integrations/verbal-edge';
import { requireUser } from '../supabase/server';
import type { ActionState } from './form';

type Db = Awaited<ReturnType<typeof requireUser>>['supabase'];

async function readFile(fd: FormData, maxBytes: number): Promise<string | { error: string }> {
  const f = fd.get('file');
  if (!(f instanceof File) || f.size === 0) return { error: 'Choose a file.' };
  if (f.size > maxBytes) return { error: `File is larger than ${Math.round(maxBytes / 1_000_000)} MB.` };
  return await f.text();
}

async function startSync(supabase: Db, uid: string, provider: string, mode: string) {
  const { data: cfg } = await supabase.from('integration_configs')
    .upsert({ user_id: uid, provider, mode, status: 'configured' }, { onConflict: 'user_id,provider' }).select('id').single();
  const { data: log } = await supabase.from('sync_logs').insert({ user_id: uid, integration_id: cfg!.id, status: 'running' }).select('id').single();
  return { configId: cfg!.id as string, logId: log!.id as string };
}

async function finishSync(supabase: Db, ids: { configId: string; logId: string }, r: { status: 'success' | 'partial' | 'failed'; seen: number; created: number; duplicate: number; rejected: number; error?: string; details?: object }) {
  await supabase.from('sync_logs').update({
    status: r.status, finished_at: new Date().toISOString(), records_seen: r.seen, records_created: r.created,
    records_duplicate: r.duplicate, records_rejected: r.rejected, error: r.error ?? null, details: r.details ?? {},
  }).eq('id', ids.logId);
  await supabase.from('integration_configs').update(r.status === 'failed' ? { status: 'error' } : { status: 'configured', last_synced_at: new Date().toISOString() }).eq('id', ids.configId);
  revalidatePath('/integrations'); revalidatePath('/assessments'); revalidatePath('/communication'); revalidatePath('/');
}

export async function importVerbalEdge(_: ActionState, fd: FormData): Promise<ActionState> {
  const text = await readFile(fd, 6_000_000);
  if (typeof text !== 'string') return text;
  const { supabase, user } = await requireUser();
  const { data: prof } = await supabase.from('profiles').select('timezone').eq('id', user.id).single();
  let plan;
  try { plan = planVerbalEdgeImport(text, prof?.timezone ?? 'UTC'); }
  catch (e) { return { error: e instanceof VerbalEdgeFormatError ? e.message : 'Could not read that file.' }; }

  const ids = await startSync(supabase, user.id, 'verbal_edge', 'file_import');
  try {
    const { data: area } = await supabase.from('development_areas').select('id').eq('slug', 'communication').maybeSingle();
    const { data: comp } = area ? await supabase.from('competencies').select('id').eq('area_id', area.id).is('parent_id', null).eq('archived', false).limit(1).maybeSingle() : { data: null };

    const versionIds = new Map<string, string>(); // `${mode}${key}` -> version id
    const assessmentIds = new Map<string, string>();
    for (const a of plan.assessments) {
      let { data: existing } = await supabase.from('assessments').select('id').eq('name', a.name).maybeSingle();
      if (!existing) {
        const ins = await supabase.from('assessments').insert({
          user_id: user.id, name: a.name, kind: 'custom', scoring_method: 'percent', area_id: area?.id ?? null, competency_id: comp?.id ?? null,
        }).select('id').single();
        if (ins.error) throw ins.error;
        existing = ins.data;
      }
      assessmentIds.set(a.mode, existing!.id);
      const { data: versions } = await supabase.from('assessment_versions').select('id, version, methodology').eq('assessment_id', existing!.id);
      let next = Math.max(0, ...(versions ?? []).map((v: { version: number }) => v.version)) + 1;
      for (const v of a.versions) {
        const found = (versions ?? []).find((x: { methodology: string }) => x.methodology.includes(v.key));
        if (found) { versionIds.set(a.mode + v.key, found.id); continue; }
        const vi = await supabase.from('assessment_versions').insert({ user_id: user.id, assessment_id: existing!.id, version: next++, methodology: v.methodology, difficulty: v.difficulty }).select('id').single();
        if (vi.error) throw vi.error;
        versionIds.set(a.mode + v.key, vi.data.id);
      }
    }

    let created = 0;
    for (let i = 0; i < plan.results.length; i += 200) {
      const batch = plan.results.slice(i, i + 200).map((r) => ({
        user_id: user.id, assessment_id: assessmentIds.get(r.mode)!, version_id: versionIds.get(r.mode + r.versionKey)!,
        purpose: 'practice', evaluator: 'import', evaluator_name: 'Verbal Edge rubric', confidence: 'medium', limitations: VE_LIMITATIONS,
        score_pct: r.scorePct, raw_score: r.scorePct, raw_results: r.rawResults, taken_at: r.takenAt, source: 'verbal_edge', external_id: r.externalId,
      }));
      const { data, error } = await supabase.from('assessment_results').upsert(batch, { onConflict: 'user_id,source,external_id', ignoreDuplicates: true }).select('id');
      if (error) throw error;
      created += data?.length ?? 0;
    }

    const { data: sess, error: se } = await supabase.from('training_sessions').upsert(plan.sessions.map((s) => ({
      user_id: user.id, title: `Verbal Edge practice (${s.attempts} attempt${s.attempts === 1 ? '' : 's'})`, scheduled_date: s.date,
      status: 'completed', area_id: area?.id ?? null, competency_id: comp?.id ?? null, source: 'verbal_edge', external_id: s.externalId,
      notes: 'Imported from Verbal Edge. Duration is not recorded by Verbal Edge, so no time is counted.',
    })), { onConflict: 'user_id,source,external_id', ignoreDuplicates: true }).select('id');
    if (se) throw se;

    const seen = plan.stats.seen;
    const duplicate = plan.results.length - created;
    await finishSync(supabase, ids, {
      status: plan.stats.rejected ? 'partial' : 'success', seen, created, duplicate, rejected: plan.stats.rejected,
      details: { unscored_skipped: plan.stats.unscored, practice_days_new: sess?.length ?? 0, response_text_not_imported: plan.stats.responsesDropped },
    });
    return { ok: `Imported ${created} new scored attempt${created === 1 ? '' : 's'} (${duplicate} already present, ${plan.stats.unscored} unscored skipped, ${plan.stats.rejected} unreadable).` };
  } catch (e) {
    await finishSync(supabase, ids, { status: 'failed', seen: plan.stats.seen, created: 0, duplicate: 0, rejected: 0, error: (e as { message?: string }).message?.slice(0, 300) ?? 'Import failed' });
    return { error: 'Import failed partway. Already-imported records are safe to re-import; duplicates are skipped.' };
  }
}

export async function importSessionsCsv(_: ActionState, fd: FormData): Promise<ActionState> {
  const text = await readFile(fd, 2_000_000);
  if (typeof text !== 'string') return text;
  const { supabase, user } = await requireUser();
  const parsed = parseSessionCsv(text);
  if (!parsed.rows.length) return { error: parsed.rejected[0]?.reason ?? 'No rows found.' };
  const { data: prof } = await supabase.from('profiles').select('timezone').eq('id', user.id).single();
  const today = todayIn(prof?.timezone ?? 'UTC');
  const future = parsed.rows.filter((r) => r.date > today);
  const rows = parsed.rows.filter((r) => r.date <= today);
  const { data: areas } = await supabase.from('development_areas').select('id, slug, name');
  const areaId = (v: string | null) => (v ? (areas ?? []).find((a: { slug: string; name: string }) => a.slug === v.toLowerCase() || a.name.toLowerCase() === v.toLowerCase())?.id ?? null : null);

  const ids = await startSync(supabase, user.id, 'generic_csv', 'file_import');
  const { data, error } = await supabase.from('training_sessions').upsert(rows.map((r) => ({
    user_id: user.id, title: r.title, scheduled_date: r.date, status: r.status, actual_minutes: r.status === 'skipped' ? null : r.minutes,
    area_id: areaId(r.area), source: 'csv_import', external_id: r.externalId,
  })), { onConflict: 'user_id,source,external_id', ignoreDuplicates: true }).select('id');
  if (error) {
    await finishSync(supabase, ids, { status: 'failed', seen: parsed.rows.length, created: 0, duplicate: 0, rejected: parsed.rejected.length, error: error.message.slice(0, 300) });
    return { error: 'Import failed. Nothing was saved.' };
  }
  const created = data?.length ?? 0;
  const rejected = parsed.rejected.length + future.length;
  await finishSync(supabase, ids, { status: rejected ? 'partial' : 'success', seen: parsed.rows.length + parsed.rejected.length, created, duplicate: rows.length - created, rejected, details: { rejected_lines: parsed.rejected.slice(0, 20), future_dated: future.length } });
  return { ok: `Imported ${created} session${created === 1 ? '' : 's'} (${rows.length - created} duplicates, ${rejected} rejected).` };
}
