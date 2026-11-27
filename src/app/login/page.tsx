import type { Metadata } from 'next';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-nav p-12 lg:flex">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 24 24" className="size-8" aria-hidden><rect width="24" height="24" rx="6" fill="#1f6fd1" /><path d="M6 17 12 6l6 11" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M9 13h6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg>
          <span className="text-sm font-semibold tracking-[0.2em] text-nav-text-strong">ASCEND</span>
        </div>
        <div className="max-w-md">
          <p className="text-3xl font-semibold leading-tight tracking-tight text-nav-text-strong">Continuous human development through disciplined execution and intelligent measurement.</p>
          <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-6 text-nav-text">
            {[['Plan', 'Standard work for every day'], ['Measure', 'Benchmarks, not checkmarks'], ['Improve', 'Evidence before levels']].map(([t, d]) => (
              <div key={t}><dt className="text-xs font-semibold uppercase tracking-widest text-nav-text-strong">{t}</dt><dd className="mt-1 text-xs leading-relaxed">{d}</dd></div>
            ))}
          </dl>
        </div>
        <p className="text-xs text-nav-text/70">Personal Development OS</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">Sign in to ASCEND</h1>
          <p className="mt-1 text-sm text-text-2">Your development data stays private to your account.</p>
          {error === 'link' && <p role="alert" className="mt-4 rounded-md bg-risk-soft px-3 py-2 text-sm text-risk">That link has expired or was already used.</p>}
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
