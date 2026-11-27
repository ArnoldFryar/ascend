import type { ReactNode } from 'react';
import { Badge, Card, CardBody, CardHeader, PageHeader } from '@/components/ui';

export function ModulePreview({ title, description, today, next, children }: { title: string; description: string; today: string[]; next: string[]; children?: ReactNode }) {
  return (
    <>
      <PageHeader title={title} description={description} actions={<Badge tone="warn">Next build pass</Badge>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">{children}</div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Works today" />
            <CardBody><ul className="list-disc space-y-1.5 pl-4 text-sm text-text-2">{today.map((t) => <li key={t}>{t}</li>)}</ul></CardBody>
          </Card>
          <Card>
            <CardHeader title="Coming in the next pass" description="Database tables for this module already exist." />
            <CardBody><ul className="list-disc space-y-1.5 pl-4 text-sm text-text-2">{next.map((t) => <li key={t}>{t}</li>)}</ul></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
