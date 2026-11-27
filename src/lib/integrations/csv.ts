/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). Pure. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export interface SessionCsvRow { date: string; title: string; minutes: number | null; status: 'completed' | 'partial' | 'skipped'; area: string | null; externalId: string }

/** Columns: date (YYYY-MM-DD), title, minutes, status (optional), area (optional slug or name). */
export function parseSessionCsv(text: string): { rows: SessionCsvRow[]; rejected: { line: number; reason: string }[] } {
  const all = parseCsv(text.replace(/^﻿/, ''));
  if (!all.length) return { rows: [], rejected: [] };
  const head = all[0]!.map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  if (col('date') < 0 || col('title') < 0) return { rows: [], rejected: [{ line: 1, reason: 'Header must include date and title columns.' }] };
  const rows: SessionCsvRow[] = [];
  const rejected: { line: number; reason: string }[] = [];
  all.slice(1, 5001).forEach((r, i) => {
    const line = i + 2;
    const date = r[col('date')]?.trim() ?? '';
    const title = r[col('title')]?.trim() ?? '';
    const minutesRaw = col('minutes') >= 0 ? r[col('minutes')]?.trim() : '';
    const statusRaw = (col('status') >= 0 ? r[col('status')]?.trim().toLowerCase() : '') || 'completed';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return rejected.push({ line, reason: 'date must be YYYY-MM-DD' });
    if (!title || title.length > 160) return rejected.push({ line, reason: 'title is required (max 160 characters)' });
    const minutes = minutesRaw ? Number(minutesRaw) : null;
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) return rejected.push({ line, reason: 'minutes must be a whole number 0-1440' });
    if (!['completed', 'partial', 'skipped'].includes(statusRaw)) return rejected.push({ line, reason: 'status must be completed, partial, or skipped' });
    rows.push({ date, title, minutes, status: statusRaw as SessionCsvRow['status'], area: (col('area') >= 0 ? r[col('area')]?.trim() : '') || null, externalId: `${date}|${title.toLowerCase()}|${minutes ?? ''}` });
  });
  return { rows, rejected };
}
