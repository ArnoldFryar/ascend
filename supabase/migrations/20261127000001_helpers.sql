-- ASCEND 0001: extensions, shared types, helper functions.

-- gen_random_uuid() is built into Postgres 13+; no extension needed.

-- Shared enums ---------------------------------------------------------------

create type public.priority_level as enum ('low', 'medium', 'high', 'critical');

create type public.goal_horizon as enum (
  'vision', 'annual', 'quarterly', 'ninety_day', 'monthly', 'weekly', 'daily'
);

create type public.session_status as enum (
  'planned', 'in_progress', 'completed', 'partial', 'skipped', 'missed', 'rescheduled'
);

create type public.day_mode as enum ('standard', 'minimum_viable', 'recovery', 'rest');

create type public.assessment_kind as enum (
  'baseline', 'recurring', 'custom', 'timed', 'knowledge', 'practical', 'self', 'external', 'ai_assisted'
);

-- How a result's raw score becomes a comparable 0-100 score.
create type public.scoring_method as enum (
  'percent',            -- raw score already 0-100
  'points',             -- raw / max_score * 100
  'rubric',             -- weighted rubric criteria
  'raw_higher_better',  -- tracked as a raw value; no percent
  'raw_lower_better'    -- tracked as a raw value; no percent (e.g. filler words per minute)
);

create type public.evaluator_type as enum ('self', 'external', 'ai', 'automated', 'import');

create type public.confidence_level as enum ('high', 'medium', 'low');

create type public.evidence_kind as enum (
  'assessment_result', 'training_session', 'recording', 'document', 'external_evaluation', 'observation', 'import'
);

create type public.data_source as enum (
  'manual', 'verbal_edge', 'stage_academy', 'vitruvian', 'google_calendar', 'google_drive', 'notion', 'anki',
  'csv_import', 'json_import', 'ascend_cognitive', 'ai'
);

-- Helpers --------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Generic audit trigger. Writes one audit_logs row per change on the attached table.
-- Defined here; audit_logs is created in 0002 before any trigger fires.
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id; v_id := old.id;
  else
    v_user := new.user_id; v_id := new.id;
  end if;
  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (
    v_user,
    lower(tg_op),
    tg_table_name,
    v_id,
    case when tg_op = 'UPDATE'
      then jsonb_build_object('changed', (
        select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
        from jsonb_each(to_jsonb(new)) n
        where n.key not in ('updated_at', 'search')
          and (to_jsonb(old) -> n.key) is distinct from n.value
      ))
      else '{}'::jsonb
    end
  );
  return coalesce(new, old);
end;
$$;
