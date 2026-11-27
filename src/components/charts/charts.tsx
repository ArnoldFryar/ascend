'use client';

import {
  Bar, BarChart, CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  ResponsiveContainer, Scatter, ComposedChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatDate } from '@/lib/dates';
import { AXIS, ChartFrame, DataTable, LegendSwatch, TooltipBox } from './frame';

type TipProps = { active?: boolean; payload?: readonly { payload?: any }[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function PlannedVsDone({ data }: { data: { date: string; planned: number; done: number; minutes: number; excluded: boolean }[] }) {
  const rows = data.map((d) => ({ ...d, label: formatDate(d.date, { month: 'numeric', day: 'numeric' }) }));
  return (
    <ChartFrame label="Planned versus completed sessions per day"
      legend={<><LegendSwatch color="var(--series-muted)" label="Planned" /><LegendSwatch color="var(--series-1)" label="Completed" /></>}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" />
            <YAxis {...AXIS} allowDecimals={false} />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={({ active, payload }: TipProps) => active && payload?.[0] ? (() => {
              const p = payload[0].payload as (typeof rows)[number];
              return <TooltipBox title={formatDate(p.date, { weekday: 'short', month: 'short', day: 'numeric' })} rows={[
                { label: 'Planned', value: String(p.planned), color: 'var(--series-muted)' }, { label: 'Completed', value: String(p.done), color: 'var(--series-1)' },
                { label: 'Minutes', value: String(p.minutes) }, ...(p.excluded ? [{ label: 'Recovery/rest day', value: 'excluded' }] : []),
              ]} />;
            })() : null} />
            <Bar dataKey="planned" fill="var(--series-muted)" radius={[4, 4, 0, 0]} maxBarSize={14} />
            <Bar dataKey="done" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      }
      table={<DataTable head={['Date', 'Planned', 'Completed', 'Minutes']} rows={data.map((d) => [d.date, d.planned, d.done, d.minutes])} />}
    />
  );
}

export function MinutesByCategory({ data, label }: { data: { name: string; minutes: number }[]; label: string }) {
  const sorted = [...data].sort((a, b) => b.minutes - a.minutes);
  return (
    <ChartFrame label={label} height={Math.max(120, sorted.length * 30)}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" {...AXIS} width={130} />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={({ active, payload }: TipProps) => active && payload?.[0] ? <TooltipBox title={String(payload[0].payload.name)} rows={[{ label: 'Minutes', value: String(payload[0].payload.minutes), color: 'var(--series-1)' }]} /> : null} />
            <Bar dataKey="minutes" fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={16} label={{ position: 'right', fill: 'var(--text-2)', fontSize: 11 }} />
          </BarChart>
        </ResponsiveContainer>
      }
      table={<DataTable head={['Category', 'Minutes']} rows={sorted.map((d) => [d.name, d.minutes])} />}
    />
  );
}

export function CompetencyRadar({ data }: { data: { name: string; current: number; target: number }[] }) {
  return (
    <ChartFrame label="Competency levels, current versus target" height={260}
      legend={<><LegendSwatch color="var(--series-1)" label="Current (evidenced)" /><LegendSwatch color="var(--series-2)" label="Target" dashed /></>}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="72%">
            <PolarGrid stroke="var(--grid)" />
            <PolarAngleAxis dataKey="name" tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fill: 'var(--text-3)', fontSize: 9 }} axisLine={false} />
            <Radar dataKey="target" stroke="var(--series-2)" strokeDasharray="4 3" strokeWidth={2} fill="none" />
            <Radar dataKey="current" stroke="var(--series-1)" strokeWidth={2} fill="var(--series-1)" fillOpacity={0.18} />
            <Tooltip content={({ active, payload }: TipProps) => active && payload?.[0] ? <TooltipBox title={String(payload[0].payload.name)} rows={[{ label: 'Current', value: `L${payload[0].payload.current}`, color: 'var(--series-1)' }, { label: 'Target', value: `L${payload[0].payload.target}`, color: 'var(--series-2)' }]} /> : null} />
          </RadarChart>
        </ResponsiveContainer>
      }
      table={<DataTable head={['Competency', 'Current', 'Target']} rows={data.map((d) => [d.name, d.current, d.target])} />}
    />
  );
}

export function BenchmarkTrend({ benchmarks, practice, unit = 'pts' }: { benchmarks: { date: string; score: number }[]; practice: { date: string; score: number }[]; unit?: string }) {
  const t = (d: string) => new Date(d).getTime();
  const bm = benchmarks.map((b) => ({ x: t(b.date), benchmark: b.score }));
  const pr = practice.map((p) => ({ x: t(p.date), practice: p.score }));
  const all = [...bm, ...pr].sort((a, b) => a.x - b.x);
  const fmt = (x: number) => new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <ChartFrame label="Benchmark scores over time"
      legend={<><LegendSwatch color="var(--series-1)" label="Benchmark" />{pr.length > 0 && <LegendSwatch color="var(--series-muted)" label="Practice (not in trend)" hollow />}</>}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={all} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} scale="time" tickFormatter={fmt} {...AXIS} />
            <YAxis domain={[0, 100]} {...AXIS} />
            <Tooltip content={({ active, payload }: TipProps) => active && payload?.[0] ? (() => {
              const p = payload[0].payload as { x: number; benchmark?: number; practice?: number };
              return <TooltipBox title={fmt(p.x)} rows={[p.benchmark != null ? { label: 'Benchmark', value: `${p.benchmark} ${unit}`, color: 'var(--series-1)' } : { label: 'Practice', value: `${p.practice} ${unit}`, color: 'var(--series-muted)' }]} />;
            })() : null} />
            <Scatter dataKey="practice" fill="var(--surface)" stroke="var(--series-muted)" strokeWidth={2} />
            <Line dataKey="benchmark" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4, fill: 'var(--series-1)', stroke: 'var(--surface)', strokeWidth: 2 }} connectNulls isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      }
      table={<DataTable head={['Date', 'Type', 'Score']} rows={[...benchmarks.map((b) => [b.date.slice(0, 10), 'Benchmark', b.score] as (string | number)[]), ...practice.map((p) => [p.date.slice(0, 10), 'Practice', p.score] as (string | number)[])].sort((a, b) => String(a[0]).localeCompare(String(b[0])))} />}
    />
  );
}

export function WeeklyTrend({ data }: { data: { week: string; adherence: number | null; minutes: number }[] }) {
  return (
    <ChartFrame label="Weekly adherence"
      legend={<LegendSwatch color="var(--series-1)" label="Adherence %" />}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="week" tickFormatter={(w: string) => formatDate(w)} {...AXIS} />
            <YAxis domain={[0, 100]} {...AXIS} />
            <Tooltip content={({ active, payload }: TipProps) => active && payload?.[0] ? <TooltipBox title={`Week of ${formatDate(String(payload[0].payload.week))}`} rows={[{ label: 'Adherence', value: payload[0].payload.adherence == null ? 'insufficient data' : `${payload[0].payload.adherence}%`, color: 'var(--series-1)' }, { label: 'Minutes', value: String(payload[0].payload.minutes) }]} /> : null} />
            <Line dataKey="adherence" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4, fill: 'var(--series-1)', stroke: 'var(--surface)', strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      }
      table={<DataTable head={['Week', 'Adherence', 'Minutes']} rows={data.map((d) => [d.week, d.adherence == null ? 'insufficient' : `${d.adherence}%`, d.minutes])} />}
    />
  );
}
