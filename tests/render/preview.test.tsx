/**
 * Writes static HTML previews of key pages (fixture data + compiled CSS) for visual QA.
 * Skipped unless ASCEND_PREVIEW_DIR is set. Run after `next build`.
 */
import { describe, it, vi } from 'vitest';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { buildFixtures } from './fixtures';
import { fakeClient } from './fake-supabase';

const fx = buildFixtures();
const client = fakeClient(fx.tables);
let currentPath = '/';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); }, notFound: () => { throw new Error('notFound'); }, usePathname: () => currentPath }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'system', setTheme: () => {} }), ThemeProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => client,
  requireUser: async () => ({ supabase: client, user: { id: 'u1', email: 'arnold@example.com' } }),
}));

const dir = process.env.ASCEND_PREVIEW_DIR;

describe.skipIf(!dir)('preview', () => {
  it('writes pages', async () => {
    mkdirSync(dir!, { recursive: true });
    const css = readdirSync('.next/static/chunks').filter((f) => f.endsWith('.css')).map((f) => `<link rel="stylesheet" href="/_next/static/chunks/${f}">`).join('');
    const { AppShell } = await import('@/components/shell/app-shell');
    const pages: [string, string, () => Promise<ReactElement>][] = [
      ['command-center', '/', async () => (await import('@/app/(app)/page')).default()],
      ['today', '/today', async () => (await import('@/app/(app)/today/page')).default()],
      ['board', '/board', async () => (await import('@/app/(app)/board/page')).default({ searchParams: Promise.resolve({ view: 'week' }) })],
      ['competency', '/competencies', async () => (await import('@/app/(app)/competencies/[id]/page')).default({ params: Promise.resolve({ id: fx.ids.competency }) })],
      ['assessment', '/assessments', async () => (await import('@/app/(app)/assessments/[id]/page')).default({ params: Promise.resolve({ id: fx.ids.assessment }) })],
      ['coach', '/coach', async () => (await import('@/app/(app)/coach/page')).default()],
    ];
    for (const [name, path, page] of pages) {
      currentPath = path;
      const body = renderToString(<AppShell userLabel="Arnold">{await page()}</AppShell>);
      for (const theme of ['light', 'dark']) {
        writeFileSync(`${dir}/${name}-${theme}.html`, `<!doctype html><html lang="en" class="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${css}</head><body class="font-sans antialiased">${body}</body></html>`);
      }
    }
  });
});
