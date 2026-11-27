-- ASCEND 0004: row-level security, grants, private storage.

-- Owner-only RLS on every user table -------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'user_preferences', 'development_areas', 'competency_frameworks', 'competencies', 'competency_prerequisites',
    'competency_criteria', 'goals', 'goal_competencies', 'goal_dependencies', 'milestones', 'goal_progress',
    'training_plans', 'training_activities', 'day_plans', 'training_sessions', 'assessments',
    'assessment_versions', 'assessment_rubrics', 'assessment_results', 'assessment_rubric_scores', 'recordings',
    'competency_evidence', 'competency_level_changes', 'learning_resources', 'lessons', 'knowledge_entries',
    'knowledge_links', 'flashcards', 'review_schedules', 'review_events', 'workout_records', 'workout_sets',
    'performance_metrics', 'performance_snapshots', 'weekly_reviews', 'pdca_cycles', 'root_cause_analyses',
    'corrective_actions', 'ai_recommendations', 'integration_configs', 'sync_logs', 'notifications'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy owner_select on public.%I for select to authenticated using (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_delete on public.%I for delete to authenticated using (user_id = (select auth.uid()))$p$, t);
  end loop;
end $$;

-- profiles is keyed on id.
alter table public.profiles enable row level security;
create policy owner_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy owner_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Level history is append-only and written by record_competency_level().
drop policy owner_update on public.competency_level_changes;
drop policy owner_delete on public.competency_level_changes;

-- Shared reference tables: system rows readable by all signed-in users; own rows fully editable.
do $$
declare t text;
begin
  foreach t in array array['metric_definitions', 'exercise_library'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy read_system_or_own on public.%I for select to authenticated using (user_id is null or user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy owner_delete on public.%I for delete to authenticated using (user_id = (select auth.uid()))$p$, t);
  end loop;
end $$;

-- Audit log: users read their own entries; nobody edits or deletes them through the API.
alter table public.audit_logs enable row level security;
create policy owner_select on public.audit_logs for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.audit_logs for insert to authenticated with check (user_id = (select auth.uid()));

-- Grants ---------------------------------------------------------------------------------------
-- anon gets nothing. authenticated gets table privileges; RLS limits rows.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
revoke update, delete on public.audit_logs from authenticated;
revoke update, delete on public.competency_level_changes from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.record_competency_level(uuid, smallint, text, uuid[]) to authenticated;
revoke execute on function public.apply_retention() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.audit_row() from authenticated;

-- Storage: one private bucket, objects stored under <user_id>/... ----------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', false, 209715200,
  array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-m4a',
        'video/webm', 'video/mp4', 'video/quicktime', 'application/pdf', 'image/png', 'image/jpeg', 'text/csv', 'application/json']
)
on conflict (id) do nothing;

create policy media_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
