import type { Rubric, ScoringMethod } from './types';

/** Comparable 0-100 score from the version's scoring method. Raw-value methods have no percent. */
export function computeScore(method: ScoringMethod, raw: number | undefined, maxScore: number | null, rubric: Rubric[], points: Map<string, number>): { score: number | null; raw: number | null; error?: string } {
  switch (method) {
    case 'percent':
      if (raw == null || raw < 0 || raw > 100) return { score: null, raw: null, error: 'Enter a score between 0 and 100.' };
      return { score: raw, raw };
    case 'points':
      if (raw == null || !maxScore) return { score: null, raw: null, error: 'Enter the points scored.' };
      if (raw < 0 || raw > maxScore) return { score: null, raw: null, error: `Points must be between 0 and ${maxScore}.` };
      return { score: Math.round((raw / maxScore) * 1000) / 10, raw };
    case 'rubric': {
      if (rubric.some((r) => !points.has(r.id))) return { score: null, raw: null, error: 'Score every rubric criterion.' };
      const totalW = rubric.reduce((a, r) => a + Number(r.weight), 0);
      const pct = rubric.reduce((a, r) => a + (points.get(r.id)! / r.max_points) * Number(r.weight), 0) / totalW;
      return { score: Math.round(pct * 1000) / 10, raw: rubric.reduce((a, r) => a + points.get(r.id)!, 0) };
    }
    case 'raw_higher_better':
    case 'raw_lower_better':
      if (raw == null) return { score: null, raw: null, error: 'Enter the measured value.' };
      return { score: null, raw };
  }
}

