// Calendar dates are plain 'YYYY-MM-DD' strings in the user's time zone.
// Arithmetic happens at UTC noon so DST shifts never move a date.

export type ISODate = string;

export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

const toUtcNoon = (d: ISODate) => new Date(`${d}T12:00:00Z`);

export function addDays(d: ISODate, n: number): ISODate {
  const t = toUtcNoon(d);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUtcNoon(a).getTime() - toUtcNoon(b).getTime()) / 86_400_000);
}

/** 0 = Sunday ... 6 = Saturday */
export function dayOfWeek(d: ISODate): number {
  return toUtcNoon(d).getUTCDay();
}

export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function weekStart(d: ISODate, weekStartsOn = 1): ISODate {
  const offset = (dayOfWeek(d) - weekStartsOn + 7) % 7;
  return addDays(d, -offset);
}

/** Calendar date of a timestamp in the given zone. */
export function dateOf(ts: string | Date, timeZone: string): ISODate {
  return todayIn(timeZone, typeof ts === 'string' ? new Date(ts) : ts);
}

export function formatDate(d: ISODate, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return toUtcNoon(d).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
}

export const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
