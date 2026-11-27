import type { Metadata } from 'next';
import { Badge, Card, CardBody, CardHeader, PageHeader, type Tone } from '@/components/ui';
import { loadBase, rows } from '@/lib/data/snapshot';
import type { IntegrationConfig, SyncLog } from '@/lib/types';
import { ImportForm } from './integrations-client';

export const metadata: Metadata = { title: 'Integrations' };

type Support = 'available' | 'manual' | 'planned' | 'unsupported';
const SUPPORT: Record<Support, { tone: Tone; label: string }> = {
  available: { tone: 'good', label: 'File import available' },
  manual: { tone: 'neutral', label: 'Manual entry' },
  planned: { tone: 'warn', label: 'Not built yet' },
  unsupported: { tone: 'neutral', label: 'No known API' },
};

const PROVIDERS: { key: string; name: string; support: Support; detail: string }[] = [
  { key: 'verbal_edge', name: 'Verbal Edge', support: 'available', detail: 'Verbal Edge stores everything on your phone and has no API. Export a backup from its Settings, then import the JSON here. Scored attempts become practice results (never benchmarks); practice days become sessions with no time counted, because Verbal Edge does not record duration. Answer text is not imported.' },
  { key: 'generic_csv', name: 'Training sessions (CSV)', support: 'available', detail: 'Columns: date, title, minutes, status (completed, partial, skipped), area. Duplicate rows are skipped on re-import. Future-dated rows are rejected.' },
  { key: 'toastmasters', name: 'Toastmasters', support: 'manual', detail: 'Record evaluator feedback as an external assessment result in the Assessment Center, with the evaluator named and conditions noted.' },
  { key: 'stage_academy', name: 'STAGE Academy', support: 'unsupported', detail: 'No API or export format has been verified for the STAGE Academy portal. Track its courses in the Learning Hub, or import session time with the CSV importer.' },
  { key: 'vitruvian', name: 'Vitruvian Trainer+', support: 'planned', detail: 'A workout CSV importer is planned with the Physical Performance module. No official Vitruvian API is assumed.' },
  { key: 'google_calendar', name: 'Google Calendar', support: 'planned', detail: 'OAuth adapter not built. Would push planned sessions as events.' },
  { key: 'google_drive', name: 'Google Drive', support: 'planned', detail: 'OAuth adapter not built. Would attach evidence documents.' },
  { key: 'notion', name: 'Notion', support: 'planned', detail: 'Adapter not built. Would sync Knowledge Vault entries.' },
  { key: 'anki', name: 'Anki', support: 'planned', detail: 'Planned: import review history from an Anki export to feed retention metrics.' },
  { key: 'wearable', name: 'Wearables', support: 'planned', detail: 'Planned via imported files. No direct device connection.' },
];

export default async function IntegrationsPage() {
  const { supabase } = await loadBase();
  const [configs, logs] = await Promise.all([
    rows<IntegrationConfig>(supabase.from('integration_configs').select('*')),
    rows<SyncLog>(supabase.from('sync_logs').select('*').order('started_at', { ascending: false }).limit(25)),
  ]);
  const cfg = new Map(configs.map((c) => [c.provider, c]));
  const providerOf = new Map(configs.map((c) => [c.id, c.provider]));

  return (
    <>
      <PageHeader title="Integrations" description="ASCEND sits above your other tools. Only working connections are labelled as connected; everything else says exactly what it is." />
      <div className="grid gap-4 lg:grid-cols-2">
        {PROVIDERS.map((p) => {
          const c = cfg.get(p.key);
          const sup = SUPPORT[p.support];
          return (
            <Card key={p.key}>
              <CardHeader title={p.name}
                description={c?.last_synced_at ? `Last import ${new Date(c.last_synced_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}` : c?.status === 'error' ? 'Last import failed' : 'Not configured'}
                action={<Badge tone={c?.status === 'error' ? 'risk' : c?.status === 'configured' ? 'good' : sup.tone}>{c?.status === 'configured' ? 'Imported' : c?.status === 'error' ? 'Error' : sup.label}</Badge>} />
              <CardBody className="space-y-3">
                <p className="text-sm text-text-2">{p.detail}</p>
                {p.key === 'verbal_edge' && <ImportForm kind="verbal_edge" accept="application/json,.json" />}
                {p.key === 'generic_csv' && <ImportForm kind="csv" accept="text/csv,.csv" />}
              </CardBody>
            </Card>
          );
        })}
      </div>
      <Card className="mt-5">
        <CardHeader title="Synchronization log" description="Every import, with counts. Duplicates are detected by source record id." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-border text-xs text-text-3"><th className="px-5 py-2 text-left font-medium">When</th><th className="px-2 py-2 text-left font-medium">Source</th><th className="px-2 py-2 text-left font-medium">Status</th><th className="px-2 py-2 text-right font-medium">Seen</th><th className="px-2 py-2 text-right font-medium">New</th><th className="px-2 py-2 text-right font-medium">Duplicate</th><th className="px-2 py-2 text-right font-medium">Rejected</th><th className="px-5 py-2 text-left font-medium">Error</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className="num px-5 py-2 text-xs">{new Date(l.started_at).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td className="px-2 text-xs">{PROVIDERS.find((p) => p.key === providerOf.get(l.integration_id))?.name ?? providerOf.get(l.integration_id)}</td>
                  <td className="px-2"><Badge tone={l.status === 'success' ? 'good' : l.status === 'failed' ? 'risk' : l.status === 'partial' ? 'warn' : 'neutral'}>{l.status}</Badge></td>
                  <td className="num px-2 text-right">{l.records_seen}</td><td className="num px-2 text-right">{l.records_created}</td>
                  <td className="num px-2 text-right text-text-3">{l.records_duplicate}</td><td className="num px-2 text-right text-text-3">{l.records_rejected}</td>
                  <td className="max-w-[240px] truncate px-5 text-xs text-risk">{l.error}</td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={8} className="px-5 py-4 text-sm text-text-2">No imports yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
