begin;

alter table public.enrollments
  add column if not exists custom_answers jsonb not null default '{}'::jsonb;

create table if not exists public.academy_enrollment_form_config (
  id text primary key check (id = 'public'),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.academy_enrollment_form_config enable row level security;
revoke all on public.academy_enrollment_form_config from public, anon, authenticated;
grant select on public.academy_enrollment_form_config to anon, authenticated;
grant all on public.academy_enrollment_form_config to service_role;
drop policy if exists academy_enrollment_form_public_read on public.academy_enrollment_form_config;
create policy academy_enrollment_form_public_read on public.academy_enrollment_form_config
  for select to anon, authenticated using (id = 'public');

-- Keep the validated application submission logic from migration 009, then
-- attach answers to configurable questions without exposing a direct insert API.
alter function public.submit_public_enrollment(jsonb) rename to submit_public_enrollment_base;
revoke all on function public.submit_public_enrollment_base(jsonb) from public, anon, authenticated;

create function public.submit_public_enrollment(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  app_id text;
  custom_values jsonb := coalesce(p_payload->'custom_answers', '{}'::jsonb);
begin
  if jsonb_typeof(custom_values) <> 'object' then
    raise exception 'Additional answers must be an object';
  end if;
  if pg_column_size(custom_values) > 16384 then
    raise exception 'Additional answers are too large';
  end if;

  app_id := public.submit_public_enrollment_base(p_payload);
  update public.enrollments
  set custom_answers = custom_values
  where application_id = app_id;
  return app_id;
end;
$$;

revoke all on function public.submit_public_enrollment(jsonb) from public, authenticated;
grant execute on function public.submit_public_enrollment(jsonb) to anon;

commit;
