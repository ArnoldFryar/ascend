// Public values are inlined at build time. Missing values fail loudly at first use, not silently.
export const env = {
  get supabaseUrl() {
    const v = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!v) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set. Copy .env.example to .env.local.');
    return v;
  },
  get supabaseAnonKey() {
    const v = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!v) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is not set. Copy .env.example to .env.local.');
    return v;
  },
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
};

/** Server-only secrets. Reading these from client code returns undefined because they lack NEXT_PUBLIC_. */
export function serverEnv() {
  return {
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    aiProvider: (process.env.AI_PROVIDER ?? 'anthropic') as 'anthropic' | 'openai',
    anthropicKey: process.env.ANTHROPIC_API_KEY,
    anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
    openaiKey: process.env.OPENAI_API_KEY,
    openaiModel: process.env.OPENAI_MODEL ?? 'gpt-5-mini',
  };
}
