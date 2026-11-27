'use client';

import { useActionState, useState, useTransition } from 'react';
import { Button, FormError } from '@/components/ui';
import { applyPlanAdjustment, decideRecommendation, generateCoach } from '@/lib/actions/coach';

export function CoachButtons({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(generateCoach, undefined);
  return (
    <form action={action} className="space-y-2">
      {([['daily_briefing', 'Daily briefing'], ['weekly_report', 'Weekly development report'], ['plan_adjustment', 'Suggest plan adjustments']] as const).map(([k, l]) => (
        <Button key={k} type="submit" name="kind" value={k} variant="secondary" className="w-full justify-start" disabled={disabled || pending}>{l}</Button>
      ))}
      {pending && <p className="text-xs text-text-3" role="status">Working…</p>}
      <FormError message={state?.error} />
    </form>
  );
}

export function Decide({ id, applicable }: { id: string; applicable: boolean }) {
  const [, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
      {applicable ? (
        <Button size="sm" onClick={() => start(async () => { const r = await applyPlanAdjustment(id); setMsg(r?.error ?? null); })}>Approve and apply</Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => start(() => decideRecommendation(id, 'accepted'))}>Mark useful</Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => start(() => decideRecommendation(id, 'dismissed'))}>Dismiss</Button>
      {msg && <p className="text-xs text-risk">{msg}</p>}
    </div>
  );
}
