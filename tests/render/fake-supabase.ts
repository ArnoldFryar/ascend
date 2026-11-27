/**
 * In-memory stand-in for the Supabase JS query builder, enough for page rendering tests.
 * Supports select/eq/neq/gte/lte/gt/lt/in/is/not/order/limit/range/single/maybeSingle and insert/update/upsert/delete as no-ops.
 */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

class Query {
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private lim: number | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private head = false;
  constructor(private rows: Row[]) {}
  select(_cols?: string, opts?: { count?: string; head?: boolean }) { if (opts?.head) this.head = true; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  gte(c: string, v: string) { this.filters.push((r) => r[c] != null && String(r[c]) >= v); return this; }
  lte(c: string, v: string) { this.filters.push((r) => r[c] != null && String(r[c]) <= v); return this; }
  gt(c: string, v: string) { this.filters.push((r) => r[c] != null && String(r[c]) > v); return this; }
  lt(c: string, v: string) { this.filters.push((r) => r[c] != null && String(r[c]) < v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  is(c: string, v: null) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _op: string, v: null) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.orders.push({ col: c, asc: o?.ascending !== false }); return this; }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.lim = b - a + 1; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  insert() { return this; }
  update() { return this; }
  upsert() { return this; }
  delete() { return this; }
  then<A, B>(ok?: ((v: { data: unknown; error: null; count?: number }) => A) | null, bad?: ((e: unknown) => B) | null) {
    let out = this.rows.filter((r) => this.filters.every((f) => f(r)));
    for (const o of [...this.orders].reverse()) out = [...out].sort((x, y) => (String(x[o.col] ?? '') < String(y[o.col] ?? '') ? -1 : String(x[o.col] ?? '') > String(y[o.col] ?? '') ? 1 : 0) * (o.asc ? 1 : -1));
    if (this.lim != null) out = out.slice(0, this.lim);
    const data = this.head ? null : this.mode === 'many' ? out : (out[0] ?? null);
    return Promise.resolve({ data, error: null, count: out.length }).then(ok, bad);
  }
}

export function fakeClient(tables: Record<string, Row[]>) {
  return {
    from: (t: string) => new Query(tables[t] ?? []),
    rpc: async () => ({ data: null, error: null }),
    auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'arnold@example.com' } }, error: null }) },
  };
}
