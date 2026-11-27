import { NextResponse } from 'next/server';
import { EXPORT_TABLES } from '@/lib/data/export';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Full data export. RLS limits every query to the signed-in user; shared reference rows are filtered out. */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const uid = auth.user.id;
  const out: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) {
    const all: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      let q = supabase.from(t).select('*').range(from, from + 999);
      if (t === 'metric_definitions' || t === 'exercise_library') q = q.eq('user_id', uid);
      const { data, error } = await q;
      if (error) return NextResponse.json({ error: `Export failed on ${t}` }, { status: 500 });
      all.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = all;
  }
  await supabase.from('audit_logs').insert({ user_id: uid, action: 'export', entity_type: 'account', details: { tables: EXPORT_TABLES.length } });
  const body = JSON.stringify({ format: 'ascend-export', version: 1, exported_at: new Date().toISOString(), user: { id: uid, email: auth.user.email }, data: out }, null, 2);
  return new NextResponse(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="ascend-export-${new Date().toISOString().slice(0, 10)}.json"`,
      'cache-control': 'no-store',
    },
  });
}
