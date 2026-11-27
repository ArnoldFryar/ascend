'use client';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

const ORDER = ['system', 'light', 'dark'] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const current = (mounted ? theme : 'system') as (typeof ORDER)[number];
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]!;
  const Icon = current === 'dark' ? Moon : current === 'light' ? Sun : Monitor;
  return (
    <button onClick={() => setTheme(next)} className="flex size-8 items-center justify-center rounded-md text-nav-text hover:bg-nav-2 hover:text-nav-text-strong" aria-label={`Theme: ${current}. Switch to ${next}.`}>
      <Icon className="size-4" />
    </button>
  );
}
