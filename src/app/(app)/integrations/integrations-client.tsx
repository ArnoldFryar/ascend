'use client';
import { useActionState } from 'react';
import { Button, FormError, Input } from '@/components/ui';
import { importSessionsCsv, importVerbalEdge } from '@/lib/actions/integrations';

export function ImportForm({ kind, accept }: { kind: 'verbal_edge' | 'csv'; accept: string }) {
  const [state, action, pending] = useActionState(kind === 'verbal_edge' ? importVerbalEdge : importSessionsCsv, undefined);
  return (
    <form action={action} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="file" name="file" accept={accept} required aria-label={kind === 'verbal_edge' ? 'Verbal Edge backup file' : 'CSV file'} className="h-auto flex-1 py-1.5 file:mr-3 file:rounded file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-xs" />
        <Button size="sm" type="submit" disabled={pending}>{pending ? 'Importing…' : 'Import'}</Button>
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p role="status" className="text-sm text-good">{state.ok}</p>}
    </form>
  );
}
