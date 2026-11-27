import { z } from 'zod';

export type ActionState = { error?: string; ok?: string } | undefined;

/** Reads FormData into a plain object; empty strings become undefined; repeated keys become arrays. */
export function formObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).filter((v): v is string => typeof v === 'string');
    const vals = all.map((v) => v.trim()).filter((v) => v !== '');
    out[key] = key.endsWith('[]') ? vals : vals[0];
  }
  return out;
}

export function parseForm<T extends z.ZodType>(schema: T, fd: FormData): { ok: true; data: z.infer<T> } | { ok: false; error: string } {
  const r = schema.safeParse(formObject(fd));
  if (r.success) return { ok: true, data: r.data };
  const issue = r.error.issues[0];
  const field = issue?.path.join('.').replace('[]', '');
  return { ok: false, error: field ? `${field.replace(/_/g, ' ')}: ${issue!.message}` : (issue?.message ?? 'Invalid input') };
}

export const zOptNum = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();
export const zOptInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max).optional();
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
export const zUuid = z.string().uuid();
export const zBool = z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean());

/** Maps database errors to messages a person can act on, without leaking internals. */
export function dbError(e: { message: string; code?: string } | null | undefined, fallback = 'Something went wrong. Nothing was saved.'): string {
  if (!e) return fallback;
  if (e.code === 'P0001' || e.code === '22023') return e.message; // our own rule messages
  if (e.code === '23505') return 'That already exists.';
  if (e.code === '23503') return 'A linked record was not found.';
  if (e.code === '23514') return 'One of the values is outside the allowed range.';
  return fallback;
}
