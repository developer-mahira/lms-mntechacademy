begin;

-- Course/year serial IDs shared by the public enrollment site and the portal.
-- Example: MN-2026-PY-0001. IDs are assigned in the database, never by browser code.

create table if not exists public.application_course_counters (
  year integer not null,
  course_code text not null,
  last_value bigint not null default 0,
  primary key (year, course_code),
  constraint application_course_counters_code check (course_code ~ '^[A-Z0-9]{2,4}$')
);
alter table public.application_course_counters enable row level security;
revoke all on public.application_course_counters from public, anon, authenticated;

create table if not exists public.application_id_history (
  id bigint generated always as identity primary key,
  old_application_id text,
  new_application_id text not null unique,
  profile_id uuid references public.profiles(id) on delete set null,
  enrollment_id uuid references public.enrollments(id) on delete set null,
  changed_at timestamptz not null default now()
);
alter table public.application_id_history enable row level security;
revoke all on public.application_id_history from public, anon;
grant select on public.application_id_history to authenticated;
drop policy if exists application_id_history_admin_read on public.application_id_history;
create policy application_id_history_admin_read on public.application_id_history
  for select to authenticated using (public.current_role() = 'admin'::public.app_role);

create or replace function public.application_course_code(p_course text)
returns text
language plpgsql immutable
set search_path = ''
as $$
declare course_name text := lower(trim(coalesce(p_course, '')));
begin
  if course_name like '%frontend%' then return 'FE';
  elsif course_name like '%backend%' then return 'BE';
  elsif course_name like '%3d%' then return '3D';
  elsif course_name like '%python%' or course_name like '%automation%' then return 'PY';
  elsif course_name like '%data science%' or course_name like '%artificial intelligence%' or course_name = 'data-science-ai' then return 'AI';
  elsif course_name like '%flutter%' or course_name like '%mobile application%' then return 'MB';
  elsif course_name like '%graphic%' then return 'GD';
  elsif course_name like '%wordpress%' then return 'WP';
  else return 'OT';
  end if;
end;
$$;

-- Make a stable old-to-new map for every official enrollment and any legacy
-- portal-only student. Linked profiles receive exactly the enrollment's ID.
create temporary table application_id_remap on commit drop as
with sources as (
  select
    'enrollment'::text as source_type,
    e.id as record_id,
    coalesce(e.portal_user_id, p.id) as profile_id,
    e.application_id as old_id,
    coalesce(nullif(e.course, ''), nullif(e.track, ''), nullif(e.batch, '')) as course_name,
    e.submitted_at as created_at
  from public.enrollments e
  left join public.profiles p on p.application_id = e.application_id

  union all

  select
    'profile'::text,
    p.id,
    p.id,
    p.application_id,
    coalesce(nullif(e.course, ''), nullif(e.track, ''), b.name),
    p.created_at
  from public.profiles p
  left join public.enrollments e on e.portal_user_id = p.id or e.application_id = p.application_id
  left join public.batches b on b.id = p.batch_id
  where p.role = 'student'
    and not exists (
      select 1 from public.enrollments linked
      where linked.portal_user_id = p.id or linked.application_id = p.application_id
    )
), numbered as (
  select
    source_type, record_id, profile_id, old_id,
    extract(year from (created_at at time zone 'Asia/Karachi'))::integer as id_year,
    public.application_course_code(course_name) as course_code,
    row_number() over (
      partition by extract(year from (created_at at time zone 'Asia/Karachi'))::integer,
                   public.application_course_code(course_name)
      order by created_at nulls last, record_id, source_type
    ) as serial
  from sources
)
select source_type, record_id, profile_id, old_id,
  'MN-' || id_year::text || '-' || course_code || '-' || lpad(serial::text, greatest(4, length(serial::text)), '0') as new_id,
  id_year, course_code, serial
from numbered;

insert into public.application_id_history(old_application_id, new_application_id, profile_id, enrollment_id)
select old_id, new_id, profile_id,
  case when source_type = 'enrollment' then record_id else null end
from application_id_remap;

-- Drop the legacy MNT-... format check before replacing IDs.
alter table public.enrollments drop constraint if exists enrollments_application_id_format;

-- The generated namespace (MN-...) is separate from the old MNT/random IDs.
update public.enrollments e
set application_id = r.new_id
from application_id_remap r
where r.source_type = 'enrollment' and r.record_id = e.id;

update public.profiles p
set application_id = r.new_id
from application_id_remap r
where r.profile_id = p.id and p.role = 'student';

-- Keep the Auth metadata copy in sync for callbacks and account tooling.
update auth.users u
set raw_user_meta_data = jsonb_set(coalesce(u.raw_user_meta_data, '{}'::jsonb), '{application_id}', to_jsonb(r.new_id), true)
from application_id_remap r
where r.profile_id = u.id;

alter table public.enrollments add constraint enrollments_application_id_format
  check (application_id ~ '^MN-[0-9]{4}-[A-Z0-9]{2,4}-[0-9]{4,}$');

drop policy if exists enrollments_public_submit on public.enrollments;
create policy enrollments_public_submit on public.enrollments
  for insert to anon
  with check (portal_user_id is null and status = 'Application Submitted');

-- Seed counters at the current maximum serial for each course/year.
insert into public.application_course_counters(year, course_code, last_value)
select year, course_code, max(serial)
from (
  select substring(application_id from '^MN-([0-9]{4})-')::integer as year,
         substring(application_id from '^MN-[0-9]{4}-([A-Z0-9]{2,4})-') as course_code,
         substring(application_id from '-([0-9]+)$')::bigint as serial
  from public.enrollments
  where application_id ~ '^MN-[0-9]{4}-[A-Z0-9]{2,4}-[0-9]{4,}$'
  union all
  select substring(application_id from '^MN-([0-9]{4})-')::integer,
         substring(application_id from '^MN-[0-9]{4}-([A-Z0-9]{2,4})-'),
         substring(application_id from '-([0-9]+)$')::bigint
  from public.profiles
  where role = 'student' and application_id ~ '^MN-[0-9]{4}-[A-Z0-9]{2,4}-[0-9]{4,}$'
) ids
group by year, course_code
on conflict(year, course_code) do update
set last_value = greatest(public.application_course_counters.last_value, excluded.last_value);

-- Called by the safe submit RPC; locks a single course/year counter row.
create or replace function public.next_enrollment_application_id(p_course text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  y integer := extract(year from (now() at time zone 'Asia/Karachi'))::integer;
  c text := public.application_course_code(p_course);
  n bigint;
begin
  if c = 'OT' then raise exception 'Choose a supported academy course'; end if;
  insert into public.application_course_counters as counter(year, course_code, last_value)
  values (y, c, 1)
  on conflict (year, course_code) do update
    set last_value = counter.last_value + 1
  returning last_value into n;
  return 'MN-' || y::text || '-' || c || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
end;
$$;

-- Public website can submit a validated field payload and receive only the
-- generated ID. It cannot read back the private enrollment row.
create or replace function public.submit_public_enrollment(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  app_id text;
  email_value text := lower(trim(coalesce(p_payload->>'email', '')));
  full_name_value text := trim(coalesce(p_payload->>'full_name', ''));
  course_value text := trim(coalesce(p_payload->>'course', ''));
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'Invalid application details'; end if;
  if pg_column_size(p_payload) > 65536 then raise exception 'Application details are too large'; end if;
  if length(full_name_value) < 2 or length(full_name_value) > 120 then raise exception 'Enter a valid full name'; end if;
  if length(email_value) > 254 or email_value !~* '^[A-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Enter a valid email'; end if;
  if public.application_course_code(course_value) = 'OT' then raise exception 'Choose a supported academy course'; end if;
  if coalesce((p_payload->>'accurate')::boolean, false) is not true
     or coalesce((p_payload->>'policies')::boolean, false) is not true
     or coalesce((p_payload->>'false_info')::boolean, false) is not true
     or coalesce((p_payload->>'privacy')::boolean, false) is not true then
    raise exception 'Please accept the required enrollment declarations';
  end if;

  app_id := public.next_enrollment_application_id(course_value);
  insert into public.enrollments (
    application_id, status, submitted_at, source, track, course, batch, schedule, mode, city, referral,
    full_name, guardian_name, date_of_birth, gender, email, phone, whatsapp, personal_city, address,
    qualification, institution, field_of_study, completion_year, student_status, computer_proficiency,
    programming_experience, technologies, previous_experience, has_laptop, internet_availability,
    previous_course, previous_course_details, reason_for_joining, expected_outcome, career_goal,
    weekly_commitment, emergency_name, emergency_relationship, emergency_phone, accurate, policies,
    false_info, privacy
  ) values (
    app_id, 'Application Submitted', now(), 'MN Tech Academy enrollment portal',
    nullif(trim(p_payload->>'track'), ''), course_value, nullif(trim(p_payload->>'batch'), ''),
    nullif(trim(p_payload->>'schedule'), ''), coalesce(nullif(trim(p_payload->>'mode'), ''), 'Online'),
    nullif(trim(p_payload->>'city'), ''), nullif(trim(p_payload->>'referral'), ''), full_name_value,
    nullif(trim(p_payload->>'guardian_name'), ''), nullif(trim(p_payload->>'date_of_birth'), ''),
    nullif(trim(p_payload->>'gender'), ''), email_value, nullif(trim(p_payload->>'phone'), ''),
    nullif(trim(p_payload->>'whatsapp'), ''), nullif(trim(p_payload->>'personal_city'), ''),
    nullif(trim(p_payload->>'address'), ''), nullif(trim(p_payload->>'qualification'), ''),
    nullif(trim(p_payload->>'institution'), ''), nullif(trim(p_payload->>'field_of_study'), ''),
    nullif(trim(p_payload->>'completion_year'), ''), nullif(trim(p_payload->>'student_status'), ''),
    nullif(trim(p_payload->>'computer_proficiency'), ''), nullif(trim(p_payload->>'programming_experience'), ''),
    nullif(trim(p_payload->>'technologies'), ''), nullif(trim(p_payload->>'previous_experience'), ''),
    nullif(trim(p_payload->>'has_laptop'), ''), nullif(trim(p_payload->>'internet_availability'), ''),
    nullif(trim(p_payload->>'previous_course'), ''), nullif(trim(p_payload->>'previous_course_details'), ''),
    nullif(trim(p_payload->>'reason_for_joining'), ''), nullif(trim(p_payload->>'expected_outcome'), ''),
    nullif(trim(p_payload->>'career_goal'), ''), nullif(trim(p_payload->>'weekly_commitment'), ''),
    nullif(trim(p_payload->>'emergency_name'), ''), nullif(trim(p_payload->>'emergency_relationship'), ''),
    nullif(trim(p_payload->>'emergency_phone'), ''), coalesce((p_payload->>'accurate')::boolean, false),
    coalesce((p_payload->>'policies')::boolean, false), coalesce((p_payload->>'false_info')::boolean, false),
    coalesce((p_payload->>'privacy')::boolean, false)
  );
  return app_id;
end;
$$;

revoke all on function public.application_course_code(text) from public;
revoke all on function public.next_enrollment_application_id(text) from public, anon, authenticated;
revoke all on function public.submit_public_enrollment(jsonb) from public, anon, authenticated;
grant execute on function public.submit_public_enrollment(jsonb) to anon;
grant execute on function public.next_enrollment_application_id(text) to service_role;

-- Anonymous clients must use the insert-and-return-ID RPC, never table insert/select.
revoke insert on public.enrollments from anon;

commit;
