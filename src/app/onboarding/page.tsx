import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';
import { OnboardingWizard } from './wizard';

export const metadata: Metadata = { title: 'Set up' };

export default async function OnboardingPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from('profiles').select('display_name, onboarded_at').eq('id', user.id).single();
  if (profile?.onboarded_at) redirect('/');
  const { data: areas } = await supabase.from('development_areas').select('slug, name').order('sort_order');
  return <OnboardingWizard areas={areas ?? []} displayName={profile?.display_name ?? ''} />;
}
