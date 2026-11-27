'use client';
import { useActionState, useState } from 'react';
import { Button, Field, FormError, Input } from '@/components/ui';
import { magicLink, signIn, signUp } from '@/lib/actions/auth';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup' | 'magic';

export function LoginForm() {
  const [mode, setMode] = useState<Mode>('signin');
  const [inState, inAction, inPending] = useActionState(signIn, undefined);
  const [upState, upAction, upPending] = useActionState(signUp, undefined);
  const [mlState, mlAction, mlPending] = useActionState(magicLink, undefined);
  const state = mode === 'signin' ? inState : mode === 'signup' ? upState : mlState;
  const action = mode === 'signin' ? inAction : mode === 'signup' ? upAction : mlAction;
  const pending = inPending || upPending || mlPending;

  return (
    <div className="mt-6">
      <div role="tablist" className="mb-5 grid grid-cols-3 rounded-lg bg-surface-2 p-1 text-xs font-medium">
        {(['signin', 'signup', 'magic'] as Mode[]).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn('rounded-md py-1.5', mode === m ? 'bg-surface text-text shadow-sm' : 'text-text-2')}>
            {m === 'signin' ? 'Sign in' : m === 'signup' ? 'Create account' : 'Email link'}
          </button>
        ))}
      </div>
      <form action={action} className="space-y-4">
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        {mode !== 'magic' && (
          <Field label="Password" htmlFor="password" hint={mode === 'signup' ? 'At least 10 characters.' : undefined}>
            <Input id="password" name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={10} />
          </Field>
        )}
        <FormError message={state?.error} />
        {state?.ok && <p role="status" className="rounded-md bg-good-soft px-3 py-2 text-sm text-good">{state.ok}</p>}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Working…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send sign-in link'}
        </Button>
      </form>
    </div>
  );
}
