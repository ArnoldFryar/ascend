/**
 * Verbal Edge adapter.
 *
 * Verbal Edge (github.com/ArnoldFryar/verbal-edge) keeps all data on the device and has no API or
 * account. Its Settings screen exports the full UserState as JSON (storage schema v1-v3). This adapter
 * imports that file. It does not duplicate any Verbal Edge feature.
 *
 * Mapping
 * - Each scored attempt becomes an ASCEND assessment result with purpose "practice", evaluator
 *   "automated", confidence "medium". Verbal Edge's rubric matches words, not meaning, and its daily
 *   challenges are not a standardised benchmark, so these never enter benchmark trends.
 * - Results are grouped into one ASCEND assessment per Verbal Edge mode and one version per
 *   (rubric version, level), so only like-for-like attempts are compared.
 * - Each practice day becomes one completed ad hoc training session. Verbal Edge doesn't record
 *   duration, so actual minutes are left empty rather than estimated.
 * - Unscored ("unverified"/"incomplete") attempts are counted in the sync log and not imported.
 * - Duplicate prevention: external_id = "<challengeId>:<epoch ms>" for results, "day:<date>" for sessions.
 */
import { z } from 'zod';
import { dateOf } from '../dates';

const attemptSchema = z.object({
  challengeId: z.string().min(1).max(120),
  mode: z.enum(['drill', 'upgrade', 'blitz', 'speak']),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  score: z.number().min(0).max(100),
  at: z.number().int().positive(),
  retry: z.boolean().optional().default(false),
  xp: z.number().optional(),
  scored: z.boolean().optional(),
  input: z.enum(['choice', 'typed', 'voice']).optional(),
  rubric: z.string().max(20).optional(),
  correctionId: z.string().max(120).optional(),
  shown: z.array(z.enum(['lead', 'evidence', 'close', 'precision'])).optional(),
  fixed: z.enum(['lead', 'evidence', 'close', 'precision']).optional(),
  response: z.string().optional(),
}).passthrough();

const backupSchema = z.object({
  version: z.number().int().min(1).max(10),
  createdAt: z.number(),
  xp: z.number(),
  attempts: z.array(z.unknown()).max(5000),
  settings: z.record(z.string(), z.unknown()),
  practiceDays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
}).passthrough();

export const MODE_NAMES: Record<string, string> = {
  drill: 'Verbal Edge: spoken scenarios',
  upgrade: 'Verbal Edge: word upgrades',
  blitz: 'Verbal Edge: blitz answers',
  speak: 'Verbal Edge: open speaking',
};

const TIER_DIFFICULTY: Record<number, number> = { 1: 2, 2: 3, 3: 4 };

export const VE_LIMITATIONS =
  "Scored by Verbal Edge's on-device rubric, which matches words rather than meaning and can miss valid answers phrased unexpectedly. Practice result, not a standardised benchmark.";

export interface VePlan {
  assessments: { mode: string; name: string; versions: { key: string; rubric: string; tier: number; difficulty: number; methodology: string }[] }[];
  results: {
    mode: string; versionKey: string; externalId: string; scorePct: number; takenAt: string;
    rawResults: Record<string, unknown>;
  }[];
  sessions: { date: string; externalId: string; attempts: number }[];
  stats: { seen: number; rejected: number; unscored: number; responsesDropped: number };
}

export class VerbalEdgeFormatError extends Error {}

export const versionKey = (rubric: string, tier: number) => `[ve:${rubric}:t${tier}]`;

/** Validates a Verbal Edge backup and returns what would be imported. Pure; no database access. */
export function planVerbalEdgeImport(json: string, timeZone: string): VePlan {
  if (json.length > 6_000_000) throw new VerbalEdgeFormatError('File is larger than a Verbal Edge backup can be (6 MB).');
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new VerbalEdgeFormatError('This file is not valid JSON.'); }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) throw new VerbalEdgeFormatError('This is not a Verbal Edge backup (missing version, attempts, or settings).');

  const stats = { seen: parsed.data.attempts.length, rejected: 0, unscored: 0, responsesDropped: 0 };
  const versions = new Map<string, Map<string, VePlan['assessments'][number]['versions'][number]>>();
  const results: VePlan['results'] = [];
  const days = new Map<string, number>();

  for (const a of parsed.data.attempts) {
    const r = attemptSchema.safeParse(a);
    if (!r.success) { stats.rejected++; continue; }
    const at = r.data;
    const date = dateOf(new Date(at.at), timeZone);
    days.set(date, (days.get(date) ?? 0) + 1);
    if (at.scored === false) { stats.unscored++; continue; }
    if (at.response) stats.responsesDropped++; // answer text stays in Verbal Edge

    const rubric = at.rubric ?? 'r1';
    const key = versionKey(rubric, at.tier);
    const modeVersions = versions.get(at.mode) ?? new Map();
    if (!modeVersions.has(key)) {
      modeVersions.set(key, {
        key, rubric, tier: at.tier, difficulty: TIER_DIFFICULTY[at.tier]!,
        methodology: `Verbal Edge on-device rubric ${rubric}, level ${at.tier}. Weighted mean of criterion levels x 100. ${key}`,
      });
    }
    versions.set(at.mode, modeVersions);
    results.push({
      mode: at.mode, versionKey: key, externalId: `${at.challengeId}:${at.at}`, scorePct: Math.round(at.score * 10) / 10,
      takenAt: new Date(at.at).toISOString(),
      rawResults: {
        challenge_id: at.challengeId, retry: at.retry, input: at.input ?? null, rubric, tier: at.tier,
        skills_shown: at.shown ?? [], fix_applied: at.fixed ?? null, correction_id: at.correctionId ?? null,
      },
    });
  }

  return {
    assessments: [...versions.entries()].map(([mode, v]) => ({ mode, name: MODE_NAMES[mode] ?? `Verbal Edge: ${mode}`, versions: [...v.values()] })),
    results,
    sessions: [...days.entries()].sort().map(([date, attempts]) => ({ date, externalId: `day:${date}`, attempts })),
    stats,
  };
}
