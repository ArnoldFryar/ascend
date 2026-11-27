import { cva, type VariantProps } from 'class-variance-authority';
import { AlertTriangle, CheckCircle2, CircleDashed, Info, OctagonAlert, PauseCircle } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { METRICS, type MetricKey } from '@/lib/metrics/definitions';
import type { MetricValue } from '@/lib/metrics/compute';
import { cn, LEVEL_LABELS } from '@/lib/utils';

// Buttons ---------------------------------------------------------------------------------

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-fg hover:bg-accent/90 shadow-sm',
        secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-2',
        ghost: 'text-text-2 hover:bg-surface-2 hover:text-text',
        danger: 'bg-risk text-white hover:bg-risk/90',
        link: 'text-accent underline-offset-4 hover:underline px-0',
      },
      size: { sm: 'h-8 px-3 text-xs', md: 'h-9 px-4', lg: 'h-11 px-5', icon: 'size-9' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({ className, variant, size, ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function LinkButton({ className, variant, size, ...props }: ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

// Layout ------------------------------------------------------------------------------------

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-text-3">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-text-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </header>
  );
}

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(10,18,34,0.04)]', className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 border-b border-border px-5 py-3.5', className)}>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-text">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-text-3">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('px-5 py-4', className)} {...props} />;
}

// Badges & status ---------------------------------------------------------------------------

const badgeTones = {
  neutral: 'bg-surface-2 text-text-2 border-border',
  accent: 'bg-accent-soft text-accent border-transparent',
  good: 'bg-good-soft text-good border-transparent',
  warn: 'bg-warn-soft text-warn border-transparent',
  risk: 'bg-risk-soft text-risk border-transparent',
} as const;
export type Tone = keyof typeof badgeTones;

export function Badge({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & { tone?: Tone }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4 [&_svg]:size-3', badgeTones[tone], className)} {...props} />;
}

const STATUS: Record<string, { tone: Tone; label: string; icon: typeof Info }> = {
  on_track: { tone: 'good', label: 'On track', icon: CheckCircle2 },
  achieved: { tone: 'good', label: 'Target reached', icon: CheckCircle2 },
  completed: { tone: 'good', label: 'Completed', icon: CheckCircle2 },
  behind: { tone: 'warn', label: 'Behind', icon: AlertTriangle },
  at_risk: { tone: 'risk', label: 'At risk', icon: OctagonAlert },
  paused: { tone: 'neutral', label: 'Paused', icon: PauseCircle },
  abandoned: { tone: 'neutral', label: 'Abandoned', icon: PauseCircle },
  not_measurable: { tone: 'neutral', label: 'Not measurable', icon: CircleDashed },
  no_data: { tone: 'neutral', label: 'No data yet', icon: CircleDashed },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { tone: 'neutral' as Tone, label: status, icon: Info };
  const Icon = s.icon;
  return <Badge tone={s.tone}><Icon aria-hidden />{s.label}</Badge>;
}

// Metric display ------------------------------------------------------------------------------

/** Native disclosure: works without JavaScript, keyboard accessible. */
export function MethodTip({ metric, extra }: { metric: MetricKey; extra?: ReactNode }) {
  const m = METRICS[metric];
  return (
    <details className="group relative inline-block no-print">
      <summary className="flex size-5 cursor-pointer list-none items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text [&::-webkit-details-marker]:hidden" aria-label={`How ${m.name} is calculated`}>
        <Info className="size-3.5" aria-hidden />
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-72 rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed text-text-2 shadow-lg">
        <p className="font-semibold text-text">{m.name}</p>
        <p className="mt-1">{m.methodology}</p>
        <p className="mt-2 text-text-3"><span className="font-medium">Minimum data:</span> {m.minimumData}</p>
        <p className="mt-1 text-text-3"><span className="font-medium">Type:</span> {m.category}, {m.objectivity.replace('_', ' ')}</p>
        {extra && <div className="mt-2 border-t border-border pt-2">{extra}</div>}
      </div>
    </details>
  );
}

export function Stat({ label, metric, value, unit, sub, tone }: {
  label: string; metric?: MetricKey; value: MetricValue | { ok: true; value: number | string; n?: number; note?: string };
  unit?: string; sub?: ReactNode; tone?: Tone;
}) {
  return (
    <div className="flex min-h-[104px] flex-col rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-text-2">{label}</p>
        {metric && <MethodTip metric={metric} />}
      </div>
      {value.ok ? (
        <>
          <p className={cn('num mt-2 text-[26px] font-semibold leading-none tracking-tight', tone === 'risk' ? 'text-risk' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-text')}>
            {value.value}{unit && <span className="ml-1 text-sm font-medium text-text-3">{unit}</span>}
          </p>
          <div className="mt-auto pt-2 text-[11px] text-text-3">{sub ?? (value.note ? value.note : 'n' in value && value.n != null ? `n = ${value.n}` : null)}</div>
        </>
      ) : (
        <Insufficient reason={value.reason} compact />
      )}
    </div>
  );
}

export function Insufficient({ reason, compact }: { reason: string; compact?: boolean }) {
  return (
    <div className={cn('flex gap-2 text-text-3', compact ? 'mt-2 flex-col' : 'items-start rounded-lg border border-dashed border-border-strong p-4')}>
      <p className={cn('font-medium text-text-2', compact ? 'text-sm' : 'text-sm')}>Insufficient data</p>
      <p className="text-[11px] leading-snug">{reason}</p>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-border-strong p-6">
      <p className="text-sm font-medium text-text">{title}</p>
      {children && <div className="max-w-prose text-sm text-text-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label, tone = 'accent' }: { value: number; max?: number; label: string; tone?: 'accent' | 'good' | 'warn' | 'risk' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const color = { accent: 'bg-accent', good: 'bg-good', warn: 'bg-warn', risk: 'bg-risk' }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={cn('h-full rounded-full', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Five-step level indicator. Target shown as an outlined step. */
export function LevelPips({ current, target }: { current: number | null; target?: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${current == null ? 'Not assessed' : `Level ${current} ${LEVEL_LABELS[current - 1]}`}${target ? `, target ${target}` : ''}`}>
      {[1, 2, 3, 4, 5].map((l) => (
        <span key={l} className={cn('h-2 w-4 rounded-sm',
          current != null && l <= current ? 'bg-accent' : 'bg-surface-3',
          target === l && 'ring-1 ring-offset-1 ring-offset-surface ring-text-2')} />
      ))}
    </span>
  );
}

// Forms ---------------------------------------------------------------------------------------

const control = 'w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text placeholder:text-text-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-60';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-9', className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-20 py-2', className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(control, 'h-9 pr-8', className)} {...props} />;
}

export function Field({ label, hint, children, className, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-text-2">{label}</label>
      {children}
      {hint && <p className="text-[11px] leading-snug text-text-3">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-md bg-risk-soft px-3 py-2 text-sm text-risk">{message}</p>;
}

export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-text-3">{title}</h2>
      {children}
    </div>
  );
}
