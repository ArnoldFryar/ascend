import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { buildFixtures } from './fixtures';
import { fakeClient } from './fake-supabase';

const fx = buildFixtures();
const client = fakeClient(fx.tables);

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => { throw new Error(`redirect:${to}`); },
  notFound: () => { throw new Error('notFound'); },
  usePathname: () => '/',
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => client,
  requireUser: async () => ({ supabase: client, user: { id: 'u1', email: 'arnold@example.com' } }),
  createServiceClient: () => client,
}));

async function render(page: Promise<ReactElement> | ReactElement) {
  const html = renderToString(await page);
  expect(html.length).toBeGreaterThan(500);
  expect(html).not.toMatch(/NaN|undefined%|\[object Object\]/);
  return html;
}

describe('pages render with realistic data', () => {
  it('Command Center', async () => {
    const { default: Page } = await import('@/app/(app)/page');
    const html = await render(Page());
    expect(html).toContain('Performance briefing');
    expect(html).toContain('Plateau');          // impromptu benchmarks are flat
    expect(html).toContain('2 not yet assessed'); // unassessed competencies are reported, never scored
  });
  it('Today', async () => { const { default: P } = await import('@/app/(app)/today/page'); expect(await render(P())).toContain('Training plan'); });
  for (const view of ['week', 'kanban', 'month', 'quarter', 'plan']) {
    it(`Training Board (${view})`, async () => { const { default: P } = await import('@/app/(app)/board/page'); await render(P({ searchParams: Promise.resolve({ view }) })); });
  }
  it('Goals', async () => { const { default: P } = await import('@/app/(app)/goals/page'); const h = await render(P()); expect(h).toContain('Raise impromptu benchmark'); expect(h).toMatch(/On track|Behind|At risk/); });
  it('Competency Matrix', async () => { const { default: P } = await import('@/app/(app)/competencies/page'); const h = await render(P()); expect(h).toContain('Not assessed'); });
  it('Competency detail', async () => { const { default: P } = await import('@/app/(app)/competencies/[id]/page'); const h = await render(P({ params: Promise.resolve({ id: fx.ids.competency }) })); expect(h).toContain('Advancement criteria'); });
  it('Assessment Center', async () => { const { default: P } = await import('@/app/(app)/assessments/page'); await render(P({ searchParams: Promise.resolve({}) })); });
  it('Assessment detail', async () => { const { default: P } = await import('@/app/(app)/assessments/[id]/page'); const h = await render(P({ params: Promise.resolve({ id: fx.ids.assessment }) })); expect(h).toContain('Plateau'); });
  it('Analytics', async () => { const { default: P } = await import('@/app/(app)/analytics/page'); const h = await render(P()); expect(h).toContain('Metric definitions'); });
  it('AI Coach', async () => { const { default: P } = await import('@/app/(app)/coach/page'); const h = await render(P()); expect(h).toContain('Approve and apply'); expect(h).toContain('Point-first drill'); });
  it('Integrations', async () => { const { default: P } = await import('@/app/(app)/integrations/page'); const h = await render(P()); expect(h).toContain('No known API'); });
  it('Settings', async () => { const { default: P } = await import('@/app/(app)/settings/page'); await render(P()); });
  it('Continuous Improvement', async () => { const { default: P } = await import('@/app/(app)/improvement/page'); const h = await render(P()); expect(h).toContain('Five Whys'); });
  it('Communication Lab', async () => { const { default: P } = await import('@/app/(app)/communication/page'); const h = await render(P()); expect(h).toContain('First-attempt mean'); });
  it('Learning Hub', async () => { const { default: P } = await import('@/app/(app)/learning/page'); await render(P()); });
});
