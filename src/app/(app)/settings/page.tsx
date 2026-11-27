import type { Metadata } from 'next';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui';
import { getProvider } from '@/lib/ai/provider';
import { loadBase, rows } from '@/lib/data/snapshot';
import type { Area } from '@/lib/types';
import { signOut } from '@/lib/actions/auth';
import { AiForm, AreasForm, DangerZone, NotificationsForm, ProfileForm, RetentionForm, WeightsForm } from './settings-client';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { supabase, profile, prefs, user } = await loadBase();
  const areas = await rows<Area>(supabase.from('development_areas').select('*').order('sort_order'));
  const provider = getProvider(prefs.ai_provider);
  return (
    <>
      <PageHeader title="Settings" description={`Signed in as ${user.email}`} actions={<form action={signOut}><button className="text-sm font-medium text-text-2 hover:text-text">Sign out</button></form>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="Profile" /><CardBody><ProfileForm profile={profile} /></CardBody></Card>
        <Card id="ai" className="scroll-mt-20"><CardHeader title="AI coaching" description={provider ? `Server provider: ${provider.name} (${provider.model})` : 'No provider key on the server'} /><CardBody><AiForm prefs={prefs} /></CardBody></Card>
        <Card><CardHeader title="Development areas" description="Training categories. Add as many as you need." /><CardBody><AreasForm areas={areas} /></CardBody></Card>
        <Card><CardHeader title="Reminders" description="Preferences are saved now. Push delivery is not built yet, so reminders do not send in this version." /><CardBody><NotificationsForm prefs={prefs} /></CardBody></Card>
        <Card><CardHeader title="Composite index and calendar" description="Weights for the optional Development index. Set a weight to 0 to exclude it." /><CardBody><WeightsForm prefs={prefs} /></CardBody></Card>
        <Card><CardHeader title="Data retention" description="Older items are deleted by the daily retention job. Leave empty to keep until you delete them." /><CardBody><RetentionForm prefs={prefs} /></CardBody></Card>
        <Card className="lg:col-span-2"><CardHeader title="Your data" /><CardBody><DangerZone /></CardBody></Card>
      </div>
    </>
  );
}
