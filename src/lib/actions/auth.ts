'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { env } from '../env';
import { createClient } from '../supabase/server';
import { parseForm, type ActionState } from './form';

const creds = z.object({ email: z.string().email().max(254), password: z.string().min(10, 'must be at least 10 characters').max(128) });

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(creds, fd);
  if (!p.ok) return { error: p.error };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: 'Email or password is incorrect.' };
  redirect('/');
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(creds, fd);
  if (!p.ok) return { error: p.error };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({ ...p.data, options: { emailRedirectTo: `${env.siteUrl}/auth/callback` } });
  if (error) return { error: error.status === 429 ? 'Too many attempts. Try again in a few minutes.' : 'Could not create the account.' };
  return { ok: 'Check your email to confirm your account.' };
}

export async function magicLink(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = parseForm(z.object({ email: z.string().email().max(254) }), fd);
  if (!p.ok) return { error: p.error };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email: p.data.email, options: { emailRedirectTo: `${env.siteUrl}/auth/callback`, shouldCreateUser: false } });
  if (error && error.status === 429) return { error: 'Too many attempts. Try again in a few minutes.' };
  // Same message whether or not the account exists.
  return { ok: 'If that account exists, a sign-in link is on its way.' };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
