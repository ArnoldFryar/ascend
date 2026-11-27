import { dayOfWeek, type ISODate } from '../dates';
import type { Activity } from '../types';

/** Whether a standard-work activity produces a session on the given date. */
export function isDueOn(a: Pick<Activity, 'active' | 'recurrence' | 'recurrence_days' | 'one_time_date'>, date: ISODate): boolean {
  if (!a.active) return false;
  const dow = dayOfWeek(date);
  switch (a.recurrence) {
    case 'once': return a.one_time_date === date;
    case 'daily': return true;
    case 'weekdays': return dow >= 1 && dow <= 5;
    case 'weekly': return a.recurrence_days.includes(dow);
  }
}

export function describeRecurrence(a: Pick<Activity, 'recurrence' | 'recurrence_days' | 'one_time_date'>): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  switch (a.recurrence) {
    case 'once': return `Once on ${a.one_time_date}`;
    case 'daily': return 'Daily';
    case 'weekdays': return 'Weekdays';
    case 'weekly': return [...a.recurrence_days].sort().map((d) => names[d]).join(', ');
  }
}
