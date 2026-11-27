import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asUser, createUser, freshDb } from './harness';

let db: PGlite;
let alice: string;
let bob: string;

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0] as T;

beforeAll(async () => {
  db = await freshDb();
  alice = await createUser(db, 'alice@example.com');
  bob = await createUser(db, 'bob@example.com');
}, 60000);

describe('new user bootstrap', () => {
  it('creates profile, preferences, default areas, and the five-level framework', async () => {
    const counts = await one<{ p: number; pref: number; areas: number; fw: number }>(
      `select (select count(*)::int from profiles where id = $1) p,
              (select count(*)::int from user_preferences where user_id = $1) pref,
              (select count(*)::int from development_areas where user_id = $1) areas,
              (select count(*)::int from competency_frameworks where user_id = $1) fw`, [alice]);
    expect(counts).toEqual({ p: 1, pref: 1, areas: 11, fw: 1 });
  });

  it('starts with AI disabled', async () => {
    const r = await one<{ ai_enabled: boolean }>('select ai_enabled from user_preferences where user_id = $1', [alice]);
    expect(r.ai_enabled).toBe(false);
  });
});

describe('row-level security', () => {
  it('hides other users rows', async () => {
    const seen = await asUser(db, bob, () => one<{ n: number }>('select count(*)::int n from development_areas where user_id = $1', [alice]));
    expect(seen.n).toBe(0);
  });

  it('rejects inserting rows owned by someone else', async () => {
    await expect(asUser(db, bob, () =>
      db.query(`insert into development_areas (user_id, name, slug) values ($1, 'X', 'x')`, [alice]))).rejects.toThrow(/row-level security/);
  });

  it('gives anon no access', async () => {
    await db.exec('set role anon');
    await expect(db.query('select * from goals')).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });

  it('blocks referencing another users parent row through a foreign key', async () => {
    const aliceArea = await one<{ id: string }>('select id from development_areas where user_id = $1 limit 1', [alice]);
    await expect(asUser(db, bob, () =>
      db.query(`insert into competencies (user_id, area_id, name) values ($1, $2, 'Sneaky')`, [bob, aliceArea.id]))).rejects.toThrow(/foreign key/);
  });

  it('keeps the audit log append-only for users', async () => {
    await asUser(db, alice, () => db.query(`insert into goals (user_id, horizon, title) values ($1, 'annual', 'Audit me')`, [alice]));
    const n = await asUser(db, alice, () => one<{ n: number }>(`select count(*)::int n from audit_logs where entity_type = 'goals'`));
    expect(n.n).toBeGreaterThan(0);
    await expect(asUser(db, alice, () => db.query('delete from audit_logs'))).rejects.toThrow(/permission denied/);
  });
});

describe('competency levels require evidence', () => {
  let compId: string;

  beforeAll(async () => {
    const c = await asUser(db, alice, () =>
      one<{ id: string; current_level: number | null }>(
        `insert into competencies (user_id, name, current_level, target_level) values ($1, 'Impromptu speaking', 4, 4) returning id, current_level`, [alice]));
    compId = c.id;
    expect(c.current_level).toBeNull(); // initial scores are never accepted
  });

  it('rejects direct level updates', async () => {
    await expect(asUser(db, alice, () => db.query('update competencies set current_level = 3 where id = $1', [compId])))
      .rejects.toThrow(/record_competency_level/);
  });

  it('rejects a level without defined criteria', async () => {
    await expect(asUser(db, alice, () =>
      db.query(`select record_competency_level($1, 2::smallint, 'Gave three structured talks', '{}')`, [compId]))).rejects.toThrow(/Define advancement criteria/);
  });

  it('rejects a level when a criterion has no evidence', async () => {
    await asUser(db, alice, () => db.query(
      `insert into competency_criteria (user_id, competency_id, level, description) values
         ($1, $2, 2, 'Delivers a structured 2-minute answer with prompting'),
         ($1, $2, 2, 'Fewer than 6 fillers per minute')`, [alice, compId]));
    await expect(asUser(db, alice, () =>
      db.query(`select record_competency_level($1, 2::smallint, 'Gave three structured talks', '{}')`, [compId]))).rejects.toThrow(/no supporting evidence/);
  });

  it('records the level when every criterion has evidence, and writes history', async () => {
    const ids = await asUser(db, alice, async () => {
      const crit = (await db.query<{ id: string }>('select id from competency_criteria where competency_id = $1 order by description', [compId])).rows;
      const out: string[] = [];
      for (const c of crit) {
        const e = await one<{ id: string }>(
          `insert into competency_evidence (user_id, competency_id, criterion_id, kind, title) values ($1, $2, $3, 'observation', 'Benchmark 2025-11') returning id`,
          [alice, compId, c.id]);
        out.push(e.id);
      }
      return out;
    });
    const change = await asUser(db, alice, () =>
      one<{ to_level: number; from_level: number | null }>(`select * from record_competency_level($1, 2::smallint, 'Both level-2 criteria met in benchmark', $2::uuid[])`, [compId, ids]));
    expect(change).toMatchObject({ to_level: 2, from_level: null });
    const c = await one<{ current_level: number; next_assessment_due: string | null }>('select current_level, next_assessment_due from competencies where id = $1', [compId]);
    expect(c.current_level).toBe(2);
    expect(c.next_assessment_due).not.toBeNull();
  });

  it('does not accept another users evidence ids', async () => {
    const bobComp = await asUser(db, bob, () => one<{ id: string }>(`insert into competencies (user_id, name) values ($1, 'Bob skill') returning id`, [bob]));
    await expect(asUser(db, bob, () =>
      db.query(`select record_competency_level($1, 1::smallint, 'Trying to borrow evidence', array[gen_random_uuid()])`, [bobComp.id]))).rejects.toThrow();
  });

  it('keeps level history append-only', async () => {
    await expect(asUser(db, alice, () => db.query('update competency_level_changes set to_level = 5'))).rejects.toThrow(/permission denied/);
  });
});

describe('assessment integrity', () => {
  it('freezes a version once results exist, and caps self-assessment confidence', async () => {
    await asUser(db, alice, async () => {
      const a = await one<{ id: string }>(`insert into assessments (user_id, name, kind) values ($1, 'Impromptu benchmark', 'recurring') returning id`, [alice]);
      const v = await one<{ id: string }>(`insert into assessment_versions (user_id, assessment_id, version, methodology, difficulty) values ($1, $2, 1, 'Rubric, 2 min', 3) returning id`, [alice, a.id]);
      await db.query(`insert into assessment_results (user_id, assessment_id, version_id, score_pct, evaluator, confidence) values ($1, $2, $3, 62, 'external', 'high')`, [alice, a.id, v.id]);
      await expect(db.query(`update assessment_versions set difficulty = 2 where id = $1`, [v.id])).rejects.toThrow(/new version/);
      await expect(db.query(`insert into assessment_results (user_id, assessment_id, version_id, score_pct, evaluator, confidence) values ($1, $2, $3, 90, 'self', 'high')`, [alice, a.id, v.id])).rejects.toThrow(/check constraint/);
    });
  });
});

describe('storage', () => {
  it('only allows objects under the users own folder', async () => {
    await asUser(db, bob, async () => {
      await db.query(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${bob}/rec.webm`]);
      await expect(db.query(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${alice}/rec.webm`])).rejects.toThrow(/row-level security/);
    });
  });
});

describe('account deletion', () => {
  it('cascades every user row', async () => {
    const tmp = await createUser(db, 'tmp@example.com');
    await asUser(db, tmp, async () => {
      await db.query(`insert into competencies (user_id, name) values ($1, 'Temp')`, [tmp]);
      await db.query(`insert into goals (user_id, horizon, title) values ($1, 'weekly', 'Temp')`, [tmp]);
    });
    await db.query('delete from auth.users where id = $1', [tmp]);
    const left = await one<{ n: number }>(
      `select (select count(*) from competencies where user_id = $1) + (select count(*) from goals where user_id = $1)
            + (select count(*) from audit_logs where user_id = $1) + (select count(*) from development_areas where user_id = $1) as n`, [tmp]);
    expect(Number(left.n)).toBe(0);
  });
});
