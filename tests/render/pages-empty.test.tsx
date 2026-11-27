import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { buildFixtures } from './fixtures';
import { fakeClient } from './fake-supabase';

// A brand-new account: profile, preferences, areas, one unassessed competency. Nothing else.
const full = buildFixtures().tables;
const client = fakeClient({
  profiles: full.profiles!, user_preferences: full.user_preferences!, development_areas: full.development_areas!,
  competencies: [{ ...full.competencies![0]!, current_level: null, last_assessed_at: null, next_assessment_due: null }],
});

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); }, notFound: () => { throw new Error('notFound'); }, usePathname: () => '/' }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => client,
  requireUser: async () => ({ supabase: client, user: { id: 'u1', email: 'new@example.com' } }),
  createServiceClient: () => client,
}));

describe('a new account shows missing data as missing', () => {
  it('Command Center never invents a score', async () => {
    const { default: Page } = await import('@/app/(app)/page');
    const html = renderToString(await Page());
    const insufficient = html.match(/Insufficient data/g)?.length ?? 0;
    expect(insufficient).toBeGreaterThanOrEqual(8);
    expect(html).toContain('No benchmark results yet');
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    // Adherence, gap, goals, recall, index: none shows a number
    expect(html).not.toMatch(/>0<span class="ml-1 text-sm font-medium text-text-3">%/);
  });
  it('Analytics renders definitions with no data', async () => {
    const { default: Page } = await import('@/app/(app)/analytics/page');
    const html = renderToString(await Page());
    expect(html).toContain('Metric definitions');
    expect(html).not.toMatch(/NaN|Infinity/);
  });
  it('Coach falls back to rules when AI is off', async () => {
    (full.user_preferences![0] as Record<string, unknown>).ai_enabled = false;
    const { default: Page } = await import('@/app/(app)/coach/page');
    const html = renderToString(await Page());
    expect(html).toContain('Rules-based coaching');
  });
});
