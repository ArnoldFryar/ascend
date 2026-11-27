-- ASCEND 0002: core relational schema.
--
-- Conventions
-- * Every user-owned row carries user_id, so row-level security is a single predicate per table.
-- * Parent tables expose unique (id, user_id). Children reference parents with composite foreign keys,
--   so a row can never point at another user's record even though FK checks bypass RLS.
-- * Nullable composite FKs use ON DELETE SET NULL (column) so user_id is never nulled.
-- * Levels, scores and ratings are range-checked. NULL means "not measured", never zero.

-- Identity -------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  vision text check (char_length(vision) <= 4000),
  timezone text not null default 'America/New_York',
  daily_minutes integer check (daily_minutes between 0 and 1440),
  weekly_minutes integer check (weekly_minutes between 0 and 10080),
  learning_methods text[] not null default '{}',
  existing_apps text[] not null default '{}',
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  -- AI controls. AI is off until the user turns it on.
  ai_enabled boolean not null default false,
  ai_provider text check (ai_provider in ('anthropic', 'openai')),
  ai_allow_sensitive boolean not null default false,  -- notes, reflections, transcripts may be sent
  ai_allow_recordings boolean not null default false, -- audio/video may be sent
  ai_daily_request_limit integer not null default 20 check (ai_daily_request_limit between 0 and 500),
  ai_monthly_token_budget integer not null default 400000 check (ai_monthly_token_budget >= 0),
  ai_tone text not null default 'direct' check (ai_tone in ('direct', 'supportive', 'analytical')),
  -- Notifications
  notifications jsonb not null default jsonb_build_object(
    'daily_training', true, 'assessments', true, 'reviews_due', true,
    'milestones', true, 'weekly_review', true, 'corrective_actions', true
  ),
  daily_reminder_time time default '07:30',
  quiet_hours_start time default '21:30',
  quiet_hours_end time default '06:30',
  -- Retention: days to keep recordings and AI outputs. NULL keeps them until deleted.
  recording_retention_days integer check (recording_retention_days between 1 and 3650),
  ai_output_retention_days integer check (ai_output_retention_days between 1 and 3650),
  -- Composite index weights (Command Center). Must be non-negative; missing components are excluded.
  index_weights jsonb not null default jsonb_build_object('adherence', 1, 'assessment', 1, 'retention', 1, 'goals', 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Measurement model ------------------------------------------------------------

-- System rows have user_id NULL and are readable by everyone. Users may add their own.
create table public.metric_definitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_.]+$'),
  name text not null,
  description text not null,
  methodology text not null,
  unit text not null,
  direction text not null check (direction in ('higher_better', 'lower_better', 'target')),
  category text not null check (category in ('leading', 'lagging', 'diagnostic')),
  objectivity text not null default 'objective' check (objectivity in ('objective', 'rubric', 'self_report', 'ai_estimate')),
  created_at timestamptz not null default now()
);
create unique index metric_definitions_key_uidx on public.metric_definitions (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), key);

-- Development structure ----------------------------------------------------------

create table public.development_areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  color text not null default 'slate',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug),
  unique (id, user_id)
);

create table public.competency_frameworks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text,
  -- Level labels; defaults to the ASCEND five-level framework.
  level_labels jsonb not null default '["Awareness","Developing","Competent","Advanced","Mastery"]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.competencies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  framework_id uuid,
  area_id uuid,
  parent_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  required_skills text[] not null default '{}',
  -- NULL = not yet assessed. Only changed through record_competency_level() with evidence.
  current_level smallint check (current_level between 1 and 5),
  target_level smallint not null default 3 check (target_level between 1 and 5),
  priority public.priority_level not null default 'medium',
  last_assessed_at timestamptz,
  next_assessment_due date,
  assessment_interval_days integer default 30 check (assessment_interval_days between 1 and 365),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (framework_id, user_id) references public.competency_frameworks (id, user_id) on delete set null (framework_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id),
  foreign key (parent_id, user_id) references public.competencies (id, user_id) on delete set null (parent_id),
  check (parent_id is null or parent_id <> id)
);

create table public.competency_prerequisites (
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid not null,
  prerequisite_id uuid not null,
  min_level smallint not null default 3 check (min_level between 1 and 5),
  primary key (competency_id, prerequisite_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete cascade,
  foreign key (prerequisite_id, user_id) references public.competencies (id, user_id) on delete cascade,
  check (competency_id <> prerequisite_id)
);

-- Advancement criteria: what must be demonstrated to hold a level.
create table public.competency_criteria (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid not null,
  level smallint not null check (level between 1 and 5),
  description text not null,
  evidence_required text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete cascade
);

-- Goals -------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid,
  area_id uuid,
  horizon public.goal_horizon not null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  success_criteria text,
  metric_definition_id uuid references public.metric_definitions (id) on delete set null,
  unit text,
  baseline_value numeric,
  target_value numeric,
  current_value numeric,
  start_date date not null default current_date,
  target_date date,
  -- Manual states. On track / behind / at risk are computed (see src/lib/metrics/goals.ts).
  manual_status text check (manual_status in ('paused', 'completed', 'abandoned')),
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.goals (id, user_id) on delete set null (parent_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id),
  check (target_date is null or target_date >= start_date),
  check (parent_id is null or parent_id <> id)
);

create table public.goal_competencies (
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  competency_id uuid not null,
  primary key (goal_id, competency_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete cascade
);

create table public.goal_dependencies (
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  depends_on_id uuid not null,
  primary key (goal_id, depends_on_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  foreign key (depends_on_id, user_id) references public.goals (id, user_id) on delete cascade,
  check (goal_id <> depends_on_id)
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  title text not null,
  -- 30/60/90-day checkpoints are milestones with day_offset set.
  day_offset smallint check (day_offset in (30, 60, 90)),
  due_date date not null,
  target_value numeric,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create table public.goal_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  value numeric not null,
  note text,
  recorded_at timestamptz not null default now(),
  source public.data_source not null default 'manual',
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

-- Training ------------------------------------------------------------------------

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text,
  active boolean not null default true,
  weekly_target_minutes integer check (weekly_target_minutes between 0 and 10080),
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

-- A standard-work definition. Sessions are the dated instances.
create table public.training_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid,
  area_id uuid,
  competency_id uuid,
  goal_id uuid,
  depends_on_activity_id uuid,
  title text not null check (char_length(title) between 1 and 160),
  description text,
  kind text not null default 'practice' check (kind in ('practice', 'learning', 'assessment', 'workout', 'review', 'reading', 'reflection')),
  -- Recurrence: 'once' uses one_time_date; 'weekly' uses recurrence_days (0 = Sunday).
  recurrence text not null default 'weekly' check (recurrence in ('once', 'daily', 'weekdays', 'weekly')),
  recurrence_days smallint[] not null default '{}',
  one_time_date date,
  planned_minutes integer not null check (planned_minutes between 1 and 600),
  priority public.priority_level not null default 'medium',
  -- Kept on a minimum viable day.
  is_essential boolean not null default false,
  minimum_minutes integer check (minimum_minutes between 1 and 600),
  preferred_start time,
  window_start time,
  window_end time,
  weekly_target_sessions smallint check (weekly_target_sessions between 1 and 21),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (plan_id, user_id) references public.training_plans (id, user_id) on delete set null (plan_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (depends_on_activity_id, user_id) references public.training_activities (id, user_id) on delete set null (depends_on_activity_id),
  check (recurrence <> 'once' or one_time_date is not null),
  check (recurrence <> 'weekly' or cardinality(recurrence_days) > 0),
  check (recurrence_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  check (window_start is null or window_end is null or window_end > window_start)
);

create table public.day_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  mode public.day_mode not null default 'standard',
  energy smallint check (energy between 1 and 5),
  available_minutes integer check (available_minutes between 0 and 1440),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_id uuid,
  area_id uuid,
  competency_id uuid,
  title text not null,
  scheduled_date date not null,
  scheduled_start time,
  sort_order integer not null default 0,
  planned_minutes integer check (planned_minutes between 0 and 600),
  actual_minutes integer check (actual_minutes between 0 and 1440),
  status public.session_status not null default 'planned',
  started_at timestamptz,
  completed_at timestamptz,
  quality smallint check (quality between 1 and 5),
  difficulty smallint check (difficulty between 1 and 5),
  focus smallint check (focus between 1 and 5),
  notes text check (char_length(notes) <= 8000),
  evidence_url text,
  rescheduled_to date,
  -- Set on the new row when a session is moved; the original keeps status 'rescheduled'.
  rescheduled_from uuid,
  source public.data_source not null default 'manual',
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (rescheduled_from, user_id) references public.training_sessions (id, user_id) on delete set null (rescheduled_from),
  foreign key (activity_id, user_id) references public.training_activities (id, user_id) on delete set null (activity_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id),
  check (status <> 'rescheduled' or rescheduled_to is not null)
);
-- One generated instance per activity per day. Moved sessions (rescheduled_from set) and ad hoc
-- sessions (activity_id NULL) are not restricted.
create unique index training_sessions_activity_day_uidx
  on public.training_sessions (user_id, activity_id, scheduled_date) where activity_id is not null and rescheduled_from is null;
create unique index training_sessions_external_uidx
  on public.training_sessions (user_id, source, external_id);

-- Assessments ---------------------------------------------------------------------

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid,
  area_id uuid,
  name text not null check (char_length(name) between 1 and 160),
  kind public.assessment_kind not null,
  scoring_method public.scoring_method not null default 'percent',
  unit text,
  recurrence_days integer check (recurrence_days between 1 and 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id)
);

-- Results are compared only within a version (same method, difficulty, instructions).
create table public.assessment_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_id uuid not null,
  version integer not null check (version >= 1),
  methodology text not null,
  instructions text,
  difficulty smallint not null default 3 check (difficulty between 1 and 5),
  time_limit_seconds integer check (time_limit_seconds between 1 and 86400),
  max_score numeric check (max_score > 0),
  created_at timestamptz not null default now(),
  unique (assessment_id, version),
  unique (id, user_id),
  foreign key (assessment_id, user_id) references public.assessments (id, user_id) on delete cascade
);

create table public.assessment_rubrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  version_id uuid not null,
  criterion text not null,
  description text,
  weight numeric not null default 1 check (weight > 0),
  max_points smallint not null default 4 check (max_points between 1 and 10),
  -- Descriptor per score point, e.g. {"1":"No structure","4":"Clear point, support, close"}.
  descriptors jsonb not null default '{}',
  sort_order integer not null default 0,
  unique (id, user_id),
  foreign key (version_id, user_id) references public.assessment_versions (id, user_id) on delete cascade
);

create table public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_id uuid not null,
  version_id uuid not null,
  -- Benchmarks feed trend lines; practice results are stored but kept out of progress trends.
  purpose text not null default 'benchmark' check (purpose in ('benchmark', 'practice')),
  evaluator public.evaluator_type not null default 'self',
  evaluator_name text,
  testing_conditions text,
  raw_results jsonb not null default '{}',
  raw_score numeric,
  score_pct numeric check (score_pct between 0 and 100),
  duration_seconds integer check (duration_seconds >= 0),
  confidence public.confidence_level not null default 'medium',
  limitations text,
  feedback text,
  recommendations text,
  taken_at timestamptz not null default now(),
  source public.data_source not null default 'manual',
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (assessment_id, user_id) references public.assessments (id, user_id) on delete cascade,
  foreign key (version_id, user_id) references public.assessment_versions (id, user_id) on delete cascade,
  -- Self and AI evaluations can never claim high confidence.
  check (evaluator not in ('self', 'ai') or confidence <> 'high'),
  check (raw_score is not null or score_pct is not null or raw_results <> '{}'::jsonb)
);
create unique index assessment_results_external_uidx
  on public.assessment_results (user_id, source, external_id);

create table public.assessment_rubric_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  result_id uuid not null,
  rubric_id uuid not null,
  points smallint not null check (points >= 0),
  note text,
  primary key (result_id, rubric_id),
  foreign key (result_id, user_id) references public.assessment_results (id, user_id) on delete cascade,
  foreign key (rubric_id, user_id) references public.assessment_rubrics (id, user_id) on delete cascade
);

-- Evidence and level history --------------------------------------------------------

create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null,
  media_type text not null check (media_type in ('audio', 'video')),
  duration_seconds integer check (duration_seconds >= 0),
  transcript text,
  transcript_source text check (transcript_source in ('user', 'device', 'ai')),
  assessment_result_id uuid,
  -- Explicit per-recording consent before it may be sent to an AI provider.
  ai_consent_at timestamptz,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (storage_path),
  foreign key (assessment_result_id, user_id) references public.assessment_results (id, user_id) on delete set null (assessment_result_id),
  check (split_part(storage_path, '/', 1) = user_id::text)
);

create table public.competency_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid not null,
  criterion_id uuid,
  kind public.evidence_kind not null,
  title text not null,
  description text,
  assessment_result_id uuid,
  training_session_id uuid,
  recording_id uuid,
  url text,
  source public.data_source not null default 'manual',
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete cascade,
  foreign key (criterion_id, user_id) references public.competency_criteria (id, user_id) on delete set null (criterion_id),
  foreign key (assessment_result_id, user_id) references public.assessment_results (id, user_id) on delete set null (assessment_result_id),
  foreign key (training_session_id, user_id) references public.training_sessions (id, user_id) on delete set null (training_session_id),
  foreign key (recording_id, user_id) references public.recordings (id, user_id) on delete set null (recording_id),
  -- A completed training session alone is activity, not evidence of competency.
  check (kind <> 'training_session' or description is not null)
);

create table public.competency_level_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid not null,
  from_level smallint check (from_level between 1 and 5),
  to_level smallint check (to_level between 1 and 5),
  rationale text not null check (char_length(rationale) between 10 and 4000),
  evidence_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete cascade
);

-- Exercise library (system rows have user_id NULL) ---------------------------------------

create table public.exercise_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  module text not null check (module in ('communication', 'cognitive', 'learning', 'physical', 'leadership')),
  key text not null check (key ~ '^[a-z0-9_.-]+$'),
  name text not null,
  description text not null,
  instructions text,
  default_difficulty smallint not null default 3 check (default_difficulty between 1 and 5),
  duration_seconds integer,
  config jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create unique index exercise_library_key_uidx on public.exercise_library (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), key);

-- Learning ----------------------------------------------------------------------------

create table public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  area_id uuid,
  competency_id uuid,
  kind text not null check (kind in ('course', 'certification', 'college_course', 'video', 'book', 'article', 'podcast', 'workshop', 'path')),
  title text not null,
  provider text,
  url text,
  status text not null default 'planned' check (status in ('planned', 'active', 'paused', 'completed', 'dropped')),
  -- 1 Exposure, 2 Comprehension, 3 Retention, 4 Application, 5 Mastery. Advanced only with a check result.
  progression_stage smallint not null default 1 check (progression_stage between 1 and 5),
  learning_objectives text[] not null default '{}',
  estimated_hours numeric check (estimated_hours >= 0),
  certification_deadline date,
  started_at date,
  completed_at date,
  source public.data_source not null default 'manual',
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (area_id, user_id) references public.development_areas (id, user_id) on delete set null (area_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id)
);

create view public.courses with (security_invoker = true) as
  select * from public.learning_resources where kind in ('course', 'certification', 'college_course');

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resource_id uuid not null,
  title text not null,
  sort_order integer not null default 0,
  completed_at timestamptz,
  minutes_spent integer check (minutes_spent >= 0),
  unique (id, user_id),
  foreign key (resource_id, user_id) references public.learning_resources (id, user_id) on delete cascade
);

-- Knowledge -----------------------------------------------------------------------------

create table public.knowledge_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 100000),
  kind text not null default 'note' check (kind in ('note', 'concept', 'insight', 'leadership_lesson', 'vocabulary', 'technique', 'framework', 'technical', 'example', 'lesson_learned')),
  -- Original material vs AI output is always distinguishable.
  origin text not null default 'user' check (origin in ('user', 'source_excerpt', 'ai_summary')),
  source_title text,
  source_url text,
  tags text[] not null default '{}',
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Links a knowledge entry to any other record. target_id is checked in application code.
create table public.knowledge_links (
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid not null,
  target_type text not null check (target_type in ('knowledge_entry', 'competency', 'goal', 'learning_resource', 'assessment')),
  target_id uuid not null,
  primary key (entry_id, target_type, target_id),
  foreign key (entry_id, user_id) references public.knowledge_entries (id, user_id) on delete cascade
);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid,
  front text not null check (char_length(front) between 1 and 2000),
  back text not null check (char_length(back) between 1 and 4000),
  origin text not null default 'user' check (origin in ('user', 'ai')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (entry_id, user_id) references public.knowledge_entries (id, user_id) on delete set null (entry_id)
);

-- Spaced repetition state (SM-2 style) for flashcards and lesson checks.
create table public.review_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('flashcard', 'lesson', 'knowledge_entry')),
  item_id uuid not null,
  ease numeric not null default 2.5 check (ease between 1.3 and 3.0),
  interval_days integer not null default 0 check (interval_days >= 0),
  repetitions integer not null default 0 check (repetitions >= 0),
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  last_grade smallint check (last_grade between 0 and 5),
  reviews integer not null default 0,
  lapses integer not null default 0,
  unique (user_id, item_type, item_id)
);

-- One row per review, so retention can be measured over time (review_schedules holds only current state).
create table public.review_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('flashcard', 'lesson', 'knowledge_entry')),
  item_id uuid not null,
  grade smallint not null check (grade between 0 and 5),
  -- Days since the previous review of this item; NULL for the first review. Delayed recall when >= 1.
  days_since_last numeric,
  reviewed_at timestamptz not null default now()
);

-- Physical ----------------------------------------------------------------------------

create table public.workout_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  performed_at timestamptz not null,
  name text not null,
  program text,
  duration_minutes integer check (duration_minutes between 0 and 1440),
  perceived_exertion smallint check (perceived_exertion between 1 and 10),
  recovery_note text,
  source public.data_source not null default 'manual',
  external_id text,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index workout_records_external_uidx
  on public.workout_records (user_id, source, external_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_id uuid not null,
  exercise text not null,
  set_index smallint not null check (set_index >= 1),
  reps smallint check (reps between 0 and 1000),
  load_kg numeric check (load_kg >= 0),
  duration_seconds integer check (duration_seconds >= 0),
  distance_m numeric check (distance_m >= 0),
  foreign key (workout_id, user_id) references public.workout_records (id, user_id) on delete cascade
);

-- Analytics -------------------------------------------------------------------------------

-- Any measurement. Always tied to a definition, so units and methodology are explicit.
create table public.performance_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  metric_definition_id uuid not null references public.metric_definitions (id) on delete restrict,
  value numeric not null,
  measured_at timestamptz not null default now(),
  context jsonb not null default '{}',
  assessment_result_id uuid,
  training_session_id uuid,
  source public.data_source not null default 'manual',
  external_id text,
  foreign key (assessment_result_id, user_id) references public.assessment_results (id, user_id) on delete cascade,
  foreign key (training_session_id, user_id) references public.training_sessions (id, user_id) on delete cascade
);
create unique index performance_metrics_external_uidx
  on public.performance_metrics (user_id, source, external_id);

create table public.performance_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period in ('week', 'month')),
  period_start date not null,
  methodology_version text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, period, period_start)
);

-- Continuous improvement ---------------------------------------------------------------------

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'weekly' check (kind in ('weekly', 'monthly', 'retrospective')),
  period_start date not null,
  period_end date not null,
  -- Snapshot of computed metrics when the review was written.
  metrics jsonb not null default '{}',
  wins text,
  gaps text,
  lessons text,
  next_focus text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, period_start),
  check (period_end >= period_start)
);

create table public.pdca_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid,
  title text not null,
  plan text,
  do_notes text,
  check_notes text,
  act_notes text,
  stage text not null default 'plan' check (stage in ('plan', 'do', 'check', 'act', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id)
);

create table public.root_cause_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competency_id uuid,
  problem text not null,
  -- Five Whys entered by the user: [{"why": "...", "because": "..."}]
  whys jsonb not null default '[]',
  -- The user's own conclusion. The system never fills this in.
  root_cause text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id),
  check (jsonb_typeof(whys) = 'array')
);

create table public.corrective_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'corrective' check (kind in ('corrective', 'preventive')),
  competency_id uuid,
  rca_id uuid,
  pdca_id uuid,
  performance_gap text not null,
  observed_problem text,
  root_cause text,
  action text not null,
  responsible text not null default 'Me',
  due_date date,
  verification_criteria text,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'verified_effective', 'ineffective', 'cancelled')),
  effectiveness_review text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (competency_id, user_id) references public.competencies (id, user_id) on delete set null (competency_id),
  foreign key (rca_id, user_id) references public.root_cause_analyses (id, user_id) on delete set null (rca_id),
  foreign key (pdca_id, user_id) references public.pdca_cycles (id, user_id) on delete set null (pdca_id),
  check (status not in ('verified_effective', 'ineffective') or effectiveness_review is not null)
);

-- AI ------------------------------------------------------------------------------------------

create table public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('daily_briefing', 'weekly_report', 'training_recommendation', 'assessment_feedback', 'plan_adjustment', 'reflection_questions', 'chat')),
  provider text not null,
  model text not null,
  prompt_version text not null,
  -- What was sent: record ids and categories, never raw secrets.
  input_manifest jsonb not null default '{}',
  output jsonb,
  -- [{ "table": "assessment_results", "id": "...", "label": "..." }] validated to exist before storing.
  cited_records jsonb not null default '[]',
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'dismissed', 'applied', 'failed', 'rejected_validation')),
  requires_approval boolean not null default false,
  tokens_in integer not null default 0 check (tokens_in >= 0),
  tokens_out integer not null default 0 check (tokens_out >= 0),
  error text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (id, user_id)
);

-- Integrations -----------------------------------------------------------------------------------

create table public.integration_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('verbal_edge', 'stage_academy', 'vitruvian', 'google_calendar', 'google_drive', 'notion', 'anki', 'generic_csv', 'generic_json', 'wearable')),
  status text not null default 'not_configured' check (status in ('not_configured', 'configured', 'error', 'disabled')),
  mode text not null default 'file_import' check (mode in ('file_import', 'api', 'webhook', 'manual')),
  -- Non-secret settings only. OAuth tokens, if ever added, belong in Supabase Vault.
  settings jsonb not null default '{}',
  permissions text[] not null default '{}',
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider),
  unique (id, user_id)
);

create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  integration_id uuid not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running', 'success', 'partial', 'failed')),
  records_seen integer not null default 0,
  records_created integer not null default 0,
  records_duplicate integer not null default 0,
  records_rejected integer not null default 0,
  error text,
  details jsonb not null default '{}',
  foreign key (integration_id, user_id) references public.integration_configs (id, user_id) on delete cascade
);

-- Notifications and audit --------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('daily_training', 'assessments', 'reviews_due', 'milestones', 'weekly_review', 'corrective_actions', 'system')),
  title text not null,
  body text,
  href text check (href is null or href like '/%'),
  scheduled_for timestamptz not null default now(),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Indexes ----------------------------------------------------------------------------------------

create index on public.development_areas (user_id, sort_order);
create index on public.competencies (user_id, area_id);
create index on public.competencies (user_id, parent_id);
create index on public.competency_criteria (competency_id, level);
create index on public.competency_evidence (competency_id, observed_at desc);
create index on public.competency_level_changes (competency_id, created_at desc);
create index on public.goals (user_id, horizon);
create index on public.goals (user_id, parent_id);
create index on public.milestones (user_id, due_date) where completed_at is null;
create index on public.goal_progress (goal_id, recorded_at desc);
create index on public.training_activities (user_id) where active;
create index on public.training_sessions (user_id, scheduled_date);
create index on public.training_sessions (user_id, competency_id, scheduled_date);
create index on public.assessments (user_id, competency_id);
create index on public.assessment_results (user_id, assessment_id, taken_at desc);
create index on public.assessment_results (version_id, purpose, taken_at);
create index on public.learning_resources (user_id, status);
create index on public.knowledge_entries using gin (search);
create index on public.knowledge_entries using gin (tags);
create index on public.review_schedules (user_id, due_at);
create index on public.review_events (user_id, reviewed_at desc);
create index on public.workout_records (user_id, performed_at desc);
create index on public.workout_sets (workout_id);
create index on public.performance_metrics (user_id, metric_definition_id, measured_at desc);
create index on public.corrective_actions (user_id, status, due_date);
create index on public.ai_recommendations (user_id, created_at desc);
create index on public.sync_logs (integration_id, started_at desc);
create index on public.notifications (user_id, scheduled_for) where read_at is null;
create index on public.audit_logs (user_id, created_at desc);

-- updated_at triggers ----------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'user_preferences', 'development_areas', 'competency_frameworks', 'competencies', 'goals',
    'milestones', 'training_plans', 'training_activities', 'day_plans', 'training_sessions', 'assessments',
    'assessment_results', 'learning_resources', 'knowledge_entries', 'weekly_reviews', 'pdca_cycles',
    'root_cause_analyses', 'corrective_actions', 'integration_configs'
  ] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Audit triggers on records where history matters ---------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'competencies', 'competency_evidence', 'assessment_results', 'goals', 'corrective_actions',
    'ai_recommendations', 'integration_configs', 'recordings'
  ] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;
