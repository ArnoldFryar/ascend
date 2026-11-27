'use client';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Chart with a table alternative. Every chart offers the table so no reading depends on color. */
export function ChartFrame({ chart, table, legend, height = 220, label }: { chart: ReactNode; table: ReactNode; legend?: ReactNode; height?: number; label: string }) {
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  return (
    <figure aria-label={label}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-2">{legend}</div>
        <div className="no-print flex rounded-md bg-surface-2 p-0.5 text-[11px]" role="group" aria-label="Display">
          {(['chart', 'table'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={cn('rounded px-2 py-0.5', mode === m ? 'bg-surface font-medium text-text shadow-sm' : 'text-text-3')}>{m === 'chart' ? 'Chart' : 'Table'}</button>
          ))}
        </div>
      </div>
      {mode === 'chart' ? <div style={{ height }}>{chart}</div> : <div className="max-h-[320px] overflow-auto">{table}</div>}
    </figure>
  );
}

export function LegendSwatch({ color, label, dashed, hollow }: { color: string; label: string; dashed?: boolean; hollow?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('inline-block h-2.5 w-2.5 rounded-sm', dashed && 'h-0 w-4 rounded-none border-t-2 border-dashed', hollow && 'border-2 bg-transparent')} style={dashed ? { borderColor: color } : hollow ? { borderColor: color } : { background: color }} />
      {label}
    </span>
  );
}

export function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-text">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-text-2">
          {r.color && <span className="inline-block size-2 rounded-sm" style={{ background: r.color }} />}
          <span>{r.label}</span><span className="num ml-auto pl-3 font-medium text-text">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-xs">
      <thead><tr className="border-b border-border text-text-3">{head.map((h, i) => <th key={h} scope="col" className={cn('py-1.5 font-medium', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-border/60">{r.map((c, j) => <td key={j} className={cn('num py-1.5', j ? 'text-right' : 'text-left')}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

export const AXIS = { stroke: 'var(--text-3)', fontSize: 11, tickLine: false, axisLine: false } as const;
