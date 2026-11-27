import 'server-only';
import { addDays, dateOf, dateRange, type ISODate } from '../dates';
import { isDueOn } from '../engine/schedule';
import type { Activity } from '../types';
import type { Db } from './snapshot';

/**
 * Creates dated sessions for every activity due in [start, end] that doesn't have one yet.
 * Past days are backfilled (never before the activity was created) so unopened days still show as
 * missed instead of silently vanishing from adherence. Idempotent: the partial unique index on
 * (user, activity, date) makes a racing duplicate fail harmlessly.
 */
export async function materializeSessions(supabase: Db, userId: string, timeZone: string, start: ISODate, end: ISODate, activities: Activity[]) {
  const active = activities.filter((a) => a.active);
  if (!active.length) return;
  const { data: existing, error: qe } = await supabase.from('training_sessions').select('activity_id, scheduled_date')
    .gte('scheduled_date', start).lte('scheduled_date', end).not('activity_id', 'is', null).is('rescheduled_from', null);
  if (qe) throw new Error(qe.message);
  const have = new Set((existing ?? []).map((r: { activity_id: string; scheduled_date: string }) => `${r.activity_id}|${r.scheduled_date}`));
  const rows = [];
  for (const date of dateRange(start, end)) {
    for (const a of active) {
      const created = a.created_at ? dateOf(a.created_at, timeZone) : start;
      if (date < created || !isDueOn(a, date) || have.has(`${a.id}|${date}`)) continue;
      rows.push({
        user_id: userId, activity_id: a.id, area_id: a.area_id, competency_id: a.competency_id, title: a.title,
        scheduled_date: date, scheduled_start: a.preferred_start, planned_minutes: a.planned_minutes, sort_order: a.sort_order,
      });
    }
  }
  if (!rows.length) return;
  const { error } = await supabase.from('training_sessions').insert(rows);
  if (!error) return;
  if (error.code !== '23505') throw new Error(error.message);
  // A concurrent request created some of these; insert the rest one by one.
  for (const r of rows) {
    const { error: e } = await supabase.from('training_sessions').insert(r);
    if (e && e.code !== '23505') throw new Error(e.message);
  }
}

/** Default window: two weeks back (missed-session visibility) and one week ahead (planning). */
export const materializeWindow = (today: ISODate) => ({ start: addDays(today, -14), end: addDays(today, 6) });
