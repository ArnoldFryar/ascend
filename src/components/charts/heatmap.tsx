'use client';
import { useState } from 'react';
import { addDays, DOW_SHORT, formatDate, weekStart } from '@/lib/dates';
import { ChartFrame, DataTable } from './frame';

const STEPS = ['var(--seq-1)', 'var(--seq-2)', 'var(--seq-3)', 'var(--seq-4)', 'var(--seq-5)'];
const stepFor = (v: number) => STEPS[Math.min(STEPS.length - 1, Math.floor(v * STEPS.length - 1e-9))]!;

export function ConsistencyHeatmap({ days, today, weeks, weekStartsOn }: { days: { date: string; value: number | null; n: number }[]; today: string; weeks: number; weekStartsOn: number }) {
  const [hover, setHover] = useState<{ date: string; value: number | null; n: number } | null>(null);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const first = weekStart(addDays(today, -(weeks - 1) * 7), weekStartsOn);
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  const cell = 16, gap = 3;

  return (
    <ChartFrame
      label="Training consistency heatmap"
      height={7 * (cell + gap) + 24}
      legend={<span className="flex items-center gap-1">Less {STEPS.map((s) => <span key={s} className="inline-block size-2.5 rounded-sm" style={{ background: s }} />)} More <span className="ml-2 inline-block size-2.5 rounded-sm" style={{ background: 'var(--seq-0)' }} /> None planned</span>}
      chart={
        <div className="relative flex gap-2 overflow-x-auto">
          <div className="flex flex-col pt-0" style={{ gap }}>{Array.from({ length: 7 }, (_, d) => <span key={d} className="h-4 text-[10px] leading-4 text-text-3">{d % 2 === 0 ? DOW_SHORT[(weekStartsOn + d) % 7] : ''}</span>)}</div>
          <svg width={weeks * (cell + gap)} height={7 * (cell + gap)} role="img" aria-label="Daily completion share">
            {cols.map((col, w) => col.map((date, d) => {
              const v = byDate.get(date);
              const future = date > today;
              return (
                <rect key={date} x={w * (cell + gap)} y={d * (cell + gap)} width={cell} height={cell} rx={3}
                  fill={future ? 'transparent' : v?.value == null ? 'var(--seq-0)' : v.value === 0 ? 'var(--surface-3)' : stepFor(v.value)}
                  stroke={date === today ? 'var(--text)' : future ? 'var(--border)' : 'none'} strokeWidth={date === today ? 1.5 : 1}
                  onMouseEnter={() => setHover(v ?? { date, value: null, n: 0 })} onMouseLeave={() => setHover(null)}>
                  <title>{`${formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}: ${v?.value == null ? 'nothing planned' : `${Math.round(v.value * 100)}% of ${v.n}`}`}</title>
                </rect>
              );
            }))}
          </svg>
          {hover && (
            <div className="pointer-events-none absolute right-0 top-0 rounded-md border border-border bg-surface px-2 py-1 text-[11px] shadow">
              {formatDate(hover.date, { weekday: 'short', month: 'short', day: 'numeric' })}: {hover.value == null ? 'nothing planned' : `${Math.round(hover.value * 100)}% of ${hover.n}`}
            </div>
          )}
        </div>
      }
      table={<DataTable head={['Date', 'Planned', 'Completion']} rows={days.filter((d) => d.n > 0).reverse().map((d) => [d.date, d.n, d.value == null ? '–' : `${Math.round(d.value * 100)}%`])} />}
    />
  );
}
