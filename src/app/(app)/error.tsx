'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-lg font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-text-2">Your data is unchanged. Try again; if it keeps happening, the reference below helps trace it.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-text-3">Ref {error.digest}</p>}
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
