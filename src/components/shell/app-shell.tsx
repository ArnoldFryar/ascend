'use client';

import { ChevronsLeft, ChevronsRight, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { MOBILE_PRIMARY, NAV_GROUPS, type NavItem } from './nav';
import { ThemeToggle } from './theme-toggle';

const ALL = NAV_GROUPS.flatMap((g) => g.items);
const NAV_KEY = 'ascend:nav-collapsed';
const navStore = {
  subscribe: (cb: () => void) => { window.addEventListener('ascend-nav', cb); window.addEventListener('storage', cb); return () => { window.removeEventListener('ascend-nav', cb); window.removeEventListener('storage', cb); }; },
  get: () => { try { return localStorage.getItem(NAV_KEY) === '1'; } catch { return false; } },
  set: (v: boolean) => { try { localStorage.setItem(NAV_KEY, v ? '1' : '0'); } catch { /* storage unavailable */ } window.dispatchEvent(new Event('ascend-nav')); },
};
const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

function Mark({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className="size-7 shrink-0" aria-hidden>
        <rect width="24" height="24" rx="6" fill="#1f6fd1" />
        <path d="M6 17 12 6l6 11" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9 13h6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!collapsed && (
        <div className="leading-none">
          <p className="text-[13px] font-semibold tracking-[0.18em] text-nav-text-strong">ASCEND</p>
          <p className="mt-1 text-[10px] text-nav-text">Personal Development OS</p>
        </div>
      )}
    </div>
  );
}

function NavLink({ item, collapsed, path, onNavigate }: { item: NavItem; collapsed: boolean; path: string; onNavigate?: () => void }) {
  const active = isActive(path, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        'group flex h-9 items-center gap-3 rounded-md px-2.5 text-[13px] transition-colors',
        active ? 'bg-nav-2 text-nav-text-strong shadow-[inset_2px_0_0_#3a8ff0]' : 'text-nav-text hover:bg-nav-2/70 hover:text-nav-text-strong',
        collapsed && 'justify-center px-0',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && item.stage === 'next' && <span className="rounded border border-white/10 px-1 text-[9px] uppercase tracking-wider text-nav-text/70">Next</span>}
    </Link>
  );
}

function NavList({ collapsed, path, onNavigate }: { collapsed: boolean; path: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((g) => (
        <div key={g.label}>
          {!collapsed && <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-nav-text/60">{g.label}</p>}
          <div className="space-y-0.5">{g.items.map((i) => <NavLink key={i.href} item={i} collapsed={collapsed} path={path} onNavigate={onNavigate} />)}</div>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children, userLabel }: { children: ReactNode; userLabel: string }) {
  const path = usePathname();
  const collapsed = useSyncExternalStore(navStore.subscribe, navStore.get, () => false);
  const [drawer, setDrawer] = useState(false);
  const toggle = () => navStore.set(!collapsed);

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-nav lg:flex', collapsed ? 'w-[68px]' : 'w-[248px]')}>
        <div className={cn('flex h-14 items-center border-b border-white/5 px-4', collapsed && 'justify-center px-0')}><Mark collapsed={collapsed} /></div>
        <NavList collapsed={collapsed} path={path} />
        <div className={cn('flex items-center gap-1 border-t border-white/5 p-3', collapsed ? 'flex-col' : 'justify-between')}>
          {!collapsed && <p className="truncate text-[11px] text-nav-text" title={userLabel}>{userLabel}</p>}
          <div className={cn('flex items-center gap-1', collapsed && 'flex-col')}>
            <ThemeToggle />
            <button onClick={toggle} className="flex size-8 items-center justify-center rounded-md text-nav-text hover:bg-nav-2 hover:text-nav-text-strong" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
              {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/5 bg-nav px-4 pt-[env(safe-area-inset-top)] lg:hidden">
          <Mark />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <button onClick={() => setDrawer(true)} className="flex size-10 items-center justify-center rounded-md text-nav-text-strong" aria-label="Open menu" aria-expanded={drawer}>
              <Menu className="size-5" />
            </button>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7 print-full">{children}</main>

        {/* Mobile bottom navigation */}
        <nav aria-label="Quick" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {MOBILE_PRIMARY.map((href) => {
            const item = ALL.find((i) => i.href === href)!;
            const Icon = item.icon;
            const active = isActive(path, href);
            return (
              <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-medium', active ? 'text-accent' : 'text-text-3')}>
                <Icon className="size-5" aria-hidden />
                {item.short ?? item.label}
              </Link>
            );
          })}
          <button onClick={() => setDrawer(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-medium text-text-3" aria-label="All modules">
            <Menu className="size-5" aria-hidden />More
          </button>
        </nav>
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[84%] max-w-[320px] flex-col bg-nav pt-[env(safe-area-inset-top)]">
            <div className="flex h-14 items-center justify-between border-b border-white/5 px-4">
              <Mark />
              <button onClick={() => setDrawer(false)} className="flex size-10 items-center justify-center text-nav-text-strong" aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <NavList collapsed={false} path={path} onNavigate={() => setDrawer(false)} />
            <p className="border-t border-white/5 p-4 text-[11px] text-nav-text">{userLabel}</p>
          </div>
        </div>
      )}
    </div>
  );
}
