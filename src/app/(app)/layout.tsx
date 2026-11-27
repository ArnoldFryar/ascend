import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { requireUser } from '@/lib/supabase/server';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from('profiles').select('display_name, onboarded_at').eq('id', user.id).single();
  if (!profile?.onboarded_at) redirect('/onboarding');
  return <AppShell userLabel={profile.display_name ?? user.email ?? 'Signed in'}>{children}</AppShell>;
}
