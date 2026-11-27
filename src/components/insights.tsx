import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import Link from 'next/link';
import type { Insight } from '@/lib/engine/briefing';
import type { CitedRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

const ICON = { positive: CheckCircle2, info: Info, attention: AlertTriangle, risk: OctagonAlert } as const;
const COLOR = { positive: 'text-good', info: 'text-text-3', attention: 'text-warn', risk: 'text-risk' } as const;
const LABEL = { positive: 'Positive', info: 'Info', attention: 'Attention', risk: 'Risk' } as const;

export function recordHref(c: Pick<CitedRecord, 'table' | 'id'>): string {
  switch (c.table) {
    case 'competencies': return `/competencies/${c.id}`;
    case 'assessments': return `/assessments/${c.id}`;
    case 'assessment_results': return `/assessments?result=${c.id}`;
    case 'goals': case 'milestones': return `/goals#${c.id}`;
    case 'corrective_actions': return `/improvement#${c.id}`;
    case 'training_activities': return '/board?view=plan';
    default: return '/';
  }
}

export function Citations({ items }: { items: CitedRecord[] }) {
  if (!items.length) return null;
  return (
    <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-text-3">
      <span>Based on:</span>
      {items.map((c) => <Link key={c.id} href={recordHref(c)} className="rounded bg-surface-2 px-1.5 text-text-2 hover:text-accent hover:underline">{c.label}</Link>)}
    </p>
  );
}

export function InsightList({ insights, limit }: { insights: Pick<Insight, 'title' | 'detail' | 'severity' | 'citations' | 'action'>[]; limit?: number }) {
  return (
    <ul className="divide-y divide-border">
      {insights.slice(0, limit).map((i, idx) => {
        const Icon = ICON[i.severity];
        return (
          <li key={idx} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <Icon className={cn('mt-0.5 size-4 shrink-0', COLOR[i.severity])} aria-label={LABEL[i.severity]} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-text">{i.title}</p>
              {i.detail && <p className="mt-0.5 text-xs leading-relaxed text-text-2">{i.detail}</p>}
              <Citations items={i.citations} />
            </div>
            {i.action && <Link href={i.action.href} className="shrink-0 self-start text-xs font-medium text-accent hover:underline">{i.action.label}</Link>}
          </li>
        );
      })}
    </ul>
  );
}
