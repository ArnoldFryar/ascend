import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const LEVEL_LABELS = ['Awareness', 'Developing', 'Competent', 'Advanced', 'Mastery'] as const;
export const levelLabel = (l: number | null | undefined) => (l == null ? 'Not assessed' : `L${l} ${LEVEL_LABELS[l - 1]}`);

export const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ''}`.trim() : `${m}m`);

export const HORIZON_LABELS: Record<string, string> = {
  vision: 'Vision', annual: 'Annual', quarterly: 'Quarterly', ninety_day: '90-day', monthly: 'Monthly', weekly: 'Weekly', daily: 'Daily',
};
