# ASCEND · Personal Development OS

Continuous human development through disciplined execution and intelligent measurement.

ASCEND is a control tower for personal and professional development. It plans daily standard work,
measures capability with versioned benchmarks, requires evidence before competency levels change,
and surfaces bottlenecks without inventing causes. Every number on screen has a documented method,
and missing data shows as missing.

## Status

This is build pass 1: the foundation and the core loop.

| Module | Status |
|---|---|
| Command Center | Live: KPI tiles with methodology, rules-based briefing, priorities, charts, heatmap, bottlenecks |
| Today (Daily Standard Work) | Live: check-in (standard, minimum viable, recovery, rest), ranked plan within a time budget with reasons, timer, quick complete, detailed logging, reschedule, drag-and-drop order, missed-session recovery, ad hoc sessions |
| Training Board | Live: weekly matrix (planned vs actual, missed), kanban, month and quarter consistency heatmaps, standard-work editor, print |
| Development Goals | Live: vision to daily hierarchy, SMART fields, numeric targets, 30/60/90 checkpoints, milestones, dependencies, linked competencies, documented status rules |
| Competency Matrix | Live: five-level framework, subskills, prerequisites, criteria per level, evidence, database-enforced level changes, history |
| Assessment Center | Live: versioned assessments, five scoring methods, weighted rubrics, benchmark vs practice, confidence and limitations, trend, velocity, plateau |
| Performance Analytics | Live: leading and lagging indicators, weekly trends, rolling averages, variance, distribution, effort vs measured change, metric definitions |
| Continuous Improvement | Live: corrective and preventive actions with verification, Five Whys, PDCA, weekly and monthly reviews, data-triggered review suggestions |
| AI Coach | Live: provider-independent (Anthropic or OpenAI), validated JSON output, citation checking, rate and token limits, approval before plan changes, works fully without AI |
| Integrations | Live: Verbal Edge backup import, training-session CSV import, sync log, duplicate prevention. Other providers are labeled honestly as not built or no known API |
| Settings | Live: profile, AI consent, reminders (stored; delivery not built), index weights, areas, retention, export, account deletion |
| Communication Lab, Cognitive Gym, Learning Hub, Physical Performance, Knowledge Vault | Next pass. Pages show what already works and what is coming; their tables already exist |

## Stack

Next.js 16 (App Router, Server Actions, `proxy.ts`), React 19, TypeScript (strict), Tailwind CSS 4,
shadcn-style components, Supabase (Postgres, Auth, Storage), Recharts, Zod, PWA (manifest + service
worker). Deploys to Vercel. `npm audit` reports 0 vulnerabilities.

## Setup

1. **Create a Supabase project.** Note the project URL, anon key, and service role key (Settings > API).
2. **Apply the migrations** in `supabase/migrations/` in filename order. With the Supabase CLI:
   `supabase link --project-ref <ref>` then `supabase db push`. Or paste each file into the SQL editor in order.
3. **Auth settings:** Authentication > URL configuration: set Site URL to your deployed URL and add
   `<site>/auth/callback` to the redirect URLs. Email confirmation can stay on.
4. **Environment:** copy `.env.example` to `.env.local` and fill it in. AI keys are optional.
5. **Run:** `npm ci && npm run dev`, open http://localhost:3000, create an account, and complete onboarding.
6. **Retention job (optional):** enable `pg_cron` and schedule
   `select cron.schedule('ascend-retention', '15 3 * * *', 'select public.apply_retention()');`

### Deploy to Vercel

Import the repository, add the same environment variables (`SUPABASE_SERVICE_ROLE_KEY` and the AI
keys as server-only, never `NEXT_PUBLIC_`), and set `NEXT_PUBLIC_SITE_URL` to the production URL.

### Install on Android or Samsung

Open the site in Chrome or Samsung Internet and choose *Install app* / *Add to Home screen*. It opens
standalone on Today, with a maskable icon and safe-area insets handled.

## Architecture

```
src/
  app/(app)/          authenticated pages (one folder per module), loading and error states
  app/login, auth/    sign-in (password, sign-up, email link) and the PKCE callback
  app/onboarding/     guided setup that generates the initial plan
  app/api/export/     full JSON export
  proxy.ts            refreshes the Supabase session; pages and actions still verify the user
  components/         ui.tsx (design system), shell/, charts/, insights
  lib/
    metrics/          definitions.ts (registry of every metric) + compute.ts (pure calculations)
    engine/           recommend.ts (adaptive daily plan), briefing.ts (rules-based insights), schedule.ts
    ai/               provider.ts (Anthropic/OpenAI via fetch), schemas.ts (Zod), context.ts, coach.ts
    integrations/     verbal-edge.ts (pure import planner), csv.ts
    actions/          Server Actions, all Zod-validated
    data/             snapshot loader, session materialization, export table list
    supabase/         server, browser, and proxy clients
supabase/migrations/  schema, rules, security, seed (generated from the metric registry)
tests/                unit, database (PGlite), and page render tests
```

### Measurement integrity, enforced in code and database

- **Competency levels** change only through `record_competency_level()`. It requires criteria defined
  for the new level, evidence on every one of them, and cited evidence ids. A trigger blocks direct
  updates; new competencies always start unassessed.
- **Assessment versions** freeze once they have results; changing method or difficulty creates a new
  version, and trends compare only within a version. Practice results never enter trends.
- **Self and AI evaluations** cannot be stored at high confidence (check constraint).
- **Adherence** never penalizes recovery or rest days or deferred non-essentials on minimum viable days.
  Past days are backfilled from each activity's creation date, so unopened days show as missed
  instead of vanishing.
- **Time invested** never substitutes planned minutes for missing actuals. Verbal Edge imports count
  practice days but zero minutes, because Verbal Edge does not record duration.
- **Composite index** uses configurable weights, drops components with insufficient data, and refuses
  to show with fewer than two.
- **AI output** is schema-validated; any citation to a record that was not in the context discards
  the whole response. Plan changes apply only after approval.

### Security

- Row-level security on every table with owner-only policies. Composite foreign keys
  `(id, user_id)` mean a row can never reference another user's record, even though FK checks
  bypass RLS. `anon` has no table access.
- Private `media` storage bucket with per-user folder policies.
- Service-role and AI keys are read only in server code (`serverEnv()`); the service role is used
  solely for account deletion.
- Sensitive text (notes, feedback, vision) goes to an AI provider only when the user opts in.
  Recordings are never sent in this version.
- Audit log (append-only for users) on competencies, evidence, results, goals, actions, AI decisions,
  integrations, recordings, consent changes, and exports.
- Security headers (HSTS, frame denial, nosniff, referrer and permissions policy). Server Actions
  validate every input with Zod and re-check ownership through RLS.
- Export everything as JSON; delete the account (storage files, then the auth user, which cascades
  to every table).

## Verification

```
npm run typecheck && npm run lint && npm test && npm run build
```

- **Unit tests:** every metric calculation, goal status rule, adaptive engine, briefing, scoring,
  Verbal Edge import mapping, and AI output and citation validation.
- **Database tests:** the real migrations run in PGlite on a stub of Supabase's auth and storage
  schemas. Covered: RLS isolation, cross-user FK blocking, anon denial, evidence-gated levels,
  version freezing, confidence caps, storage folder policies, and cascade deletion. The migrations
  were also applied to PostgreSQL 16 to check the upsert conflict targets.
- **Render tests:** every page renders against an in-memory fake of the Supabase client with a
  realistic six-week account, and a brand-new account must show "Insufficient data" rather than numbers.

Not yet verified end to end: sign-in and writes against a live Supabase project (Auth and PostgREST
were not run during development). The first deploy should walk through sign-up, onboarding, logging a
session, recording a benchmark, and a Verbal Edge import.

## Verbal Edge

Verbal Edge keeps data on the device and has no API. In Verbal Edge, Settings > export backup; in
ASCEND, Integrations > Verbal Edge > Import. Scored attempts become practice results, grouped by
mode and versioned by rubric and level. Re-importing is safe because duplicates are skipped. Answer
text is never imported.

## Next pass

Communication Lab recording, playback, and consented transcription with objective speech metrics;
Cognitive Gym exercises with adaptive difficulty and delayed recall; Learning Hub with evidence-gated
progression; Knowledge Vault with search and flashcards (feeding delayed recall); Physical Performance
with CSV import; notification delivery; calendar integration.
