import {
  Activity, BookOpen, Brain, Compass, Dumbbell, Gauge, GraduationCap, LayoutGrid, LineChart, ListChecks, Mic,
  Plug, RefreshCcw, Settings, Sparkles, Target, type LucideIcon,
} from 'lucide-react';

export interface NavItem { href: string; label: string; icon: LucideIcon; stage: 'live' | 'next'; short?: string }

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: 'Operate', items: [
    { href: '/', label: 'Command Center', icon: Gauge, short: 'Home', stage: 'live' },
    { href: '/today', label: 'Today', icon: ListChecks, short: 'Today', stage: 'live' },
    { href: '/board', label: 'Training Board', icon: LayoutGrid, stage: 'live' },
  ] },
  { label: 'Develop', items: [
    { href: '/goals', label: 'Development Goals', icon: Target, stage: 'live' },
    { href: '/competencies', label: 'Competency Matrix', icon: Compass, short: 'Matrix', stage: 'live' },
    { href: '/assessments', label: 'Assessment Center', icon: Activity, stage: 'live' },
    { href: '/communication', label: 'Communication Lab', icon: Mic, stage: 'next' },
    { href: '/cognitive', label: 'Cognitive Gym', icon: Brain, stage: 'next' },
    { href: '/learning', label: 'Learning Hub', icon: GraduationCap, stage: 'next' },
    { href: '/physical', label: 'Physical Performance', icon: Dumbbell, stage: 'next' },
  ] },
  { label: 'Improve', items: [
    { href: '/analytics', label: 'Performance Analytics', icon: LineChart, short: 'Analytics', stage: 'live' },
    { href: '/improvement', label: 'Continuous Improvement', icon: RefreshCcw, stage: 'live' },
    { href: '/coach', label: 'AI Coach', icon: Sparkles, stage: 'live' },
    { href: '/vault', label: 'Knowledge Vault', icon: BookOpen, stage: 'next' },
  ] },
  { label: 'System', items: [
    { href: '/integrations', label: 'Integrations', icon: Plug, stage: 'live' },
    { href: '/settings', label: 'Settings', icon: Settings, stage: 'live' },
  ] },
];

export const MOBILE_PRIMARY = ['/', '/today', '/competencies', '/analytics'];
