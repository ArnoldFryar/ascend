-- ASCEND 0003: domain rules enforced in the database, and new-user bootstrap.

-- Audit rows for a user who is being deleted would violate the FK; skip them.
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
    if not exists (select 1 from auth.users u where u.id = v_user) then
      return old;
    end if;
  else
    v_user := new.user_id; v_id := new.id;
  end if;
  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (
    v_user, lower(tg_op), tg_table_name, v_id,
    case when tg_op = 'UPDATE'
      then jsonb_build_object('changed', (
        select coalesce(jsonb_agg(n.key), '[]'::jsonb)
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

-- Competency levels ------------------------------------------------------------------------
--
-- Rule: a level is never raised because training was completed. Raising a competency to level N
-- requires that every advancement criterion defined for level N has at least one piece of evidence.
-- All level changes go through record_competency_level(), which writes the history row.

create or replace function public.guard_competency_level()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_level is distinct from old.current_level
     and coalesce(current_setting('ascend.level_change', true), '') <> 'on' then
    raise exception 'Competency levels change only through record_competency_level()'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guard_level before update of current_level on public.competencies
  for each row execute function public.guard_competency_level();

-- New competencies always start unassessed.
create or replace function public.force_unassessed_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.current_level := null;
  new.last_assessed_at := null;
  return new;
end;
$$;

create trigger force_unassessed before insert on public.competencies
  for each row execute function public.force_unassessed_on_insert();

create or replace function public.record_competency_level(
  p_competency_id uuid,
  p_to_level smallint,
  p_rationale text,
  p_evidence_ids uuid[] default '{}'
)
returns public.competency_level_changes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_comp public.competencies;
  v_missing integer;
  v_criteria integer;
  v_bad_evidence integer;
  v_change public.competency_level_changes;
begin
  select * into v_comp from public.competencies where id = p_competency_id for update;
  if not found then
    raise exception 'Competency not found' using errcode = 'P0002';
  end if;
  if p_to_level is not null and (p_to_level < 1 or p_to_level > 5) then
    raise exception 'Level must be between 1 and 5' using errcode = '22023';
  end if;
  if p_rationale is null or char_length(trim(p_rationale)) < 10 then
    raise exception 'A rationale of at least 10 characters is required' using errcode = '22023';
  end if;

  select count(*) into v_bad_evidence
  from unnest(coalesce(p_evidence_ids, '{}')) e(id)
  where not exists (
    select 1 from public.competency_evidence ce where ce.id = e.id and ce.competency_id = p_competency_id
  );
  if v_bad_evidence > 0 then
    raise exception 'Evidence must belong to this competency' using errcode = '22023';
  end if;

  if p_to_level is not null and p_to_level > coalesce(v_comp.current_level, 0) then
    select count(*) into v_criteria
    from public.competency_criteria c
    where c.competency_id = p_competency_id and c.level = p_to_level;
    if v_criteria = 0 then
      raise exception 'Define advancement criteria for level % before recording it', p_to_level
        using errcode = 'P0001';
    end if;

    select count(*) into v_missing
    from public.competency_criteria c
    where c.competency_id = p_competency_id and c.level = p_to_level
      and not exists (select 1 from public.competency_evidence ce where ce.criterion_id = c.id);
    if v_missing > 0 then
      raise exception '% level-% criteria have no supporting evidence', v_missing, p_to_level
        using errcode = 'P0001';
    end if;

    if cardinality(coalesce(p_evidence_ids, '{}')) = 0 then
      raise exception 'Cite the evidence that supports this level' using errcode = 'P0001';
    end if;
  end if;

  perform set_config('ascend.level_change', 'on', true);
  update public.competencies
     set current_level = p_to_level,
         last_assessed_at = now(),
         next_assessment_due = current_date + coalesce(assessment_interval_days, 30)
   where id = p_competency_id;
  perform set_config('ascend.level_change', 'off', true);

  insert into public.competency_level_changes (user_id, competency_id, from_level, to_level, rationale, evidence_ids)
  values (v_comp.user_id, p_competency_id, v_comp.current_level, p_to_level, trim(p_rationale), coalesce(p_evidence_ids, '{}'))
  returning * into v_change;

  return v_change;
end;
$$;

-- Assessment versions are immutable once a result references them, so comparisons stay valid.
create or replace function public.guard_assessment_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.assessment_results r where r.version_id = old.id) and (
       new.methodology is distinct from old.methodology
    or new.difficulty is distinct from old.difficulty
    or new.time_limit_seconds is distinct from old.time_limit_seconds
    or new.max_score is distinct from old.max_score
  ) then
    raise exception 'This version has results. Create a new version instead of editing it.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guard_version before update on public.assessment_versions
  for each row execute function public.guard_assessment_version();

-- New user bootstrap -----------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;

  insert into public.development_areas (user_id, name, slug, color, sort_order)
  select new.id, a.name, a.slug, a.color, a.ord
  from (values
    ('Communication', 'communication', 'blue', 1),
    ('Memory development', 'memory', 'violet', 2),
    ('Vocabulary', 'vocabulary', 'indigo', 3),
    ('Cognitive performance', 'cognitive', 'cyan', 4),
    ('Computer science', 'computer-science', 'sky', 5),
    ('Artificial intelligence', 'ai', 'teal', 6),
    ('Leadership', 'leadership', 'emerald', 7),
    ('Professional development', 'professional', 'slate', 8),
    ('Physical fitness', 'fitness', 'orange', 9),
    ('Reading', 'reading', 'amber', 10),
    ('Personal productivity', 'productivity', 'stone', 11)
  ) as a(name, slug, color, ord)
  on conflict (user_id, slug) do nothing;

  insert into public.competency_frameworks (user_id, name, description)
  values (new.id, 'ASCEND five-level framework', 'Awareness, Developing, Competent, Advanced, Mastery.');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Retention ------------------------------------------------------------------------------------
-- Deletes rows past each user's retention window. Schedule daily with pg_cron:
--   select cron.schedule('ascend-retention', '15 3 * * *', 'select public.apply_retention()');
-- Storage objects for deleted recordings are removed by the app (see src/lib/retention.ts) because
-- storage files must be deleted through the Storage API.

create or replace function public.apply_retention()
returns table (recordings_deleted integer, ai_outputs_deleted integer)
language plpgsql
security definer
set search_path = ''
as $$
declare r integer; a integer;
begin
  delete from public.recordings rec
  using public.user_preferences p
  where p.user_id = rec.user_id and p.recording_retention_days is not null
    and rec.recorded_at < now() - make_interval(days => p.recording_retention_days);
  get diagnostics r = row_count;

  delete from public.ai_recommendations ai
  using public.user_preferences p
  where p.user_id = ai.user_id and p.ai_output_retention_days is not null
    and ai.created_at < now() - make_interval(days => p.ai_output_retention_days);
  get diagnostics a = row_count;

  return query select r, a;
end;
$$;

revoke execute on function public.apply_retention() from public;
