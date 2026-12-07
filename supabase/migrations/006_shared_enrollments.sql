-- Shared official enrollment records. Main website may submit an application;
-- portal auth users can read only the application linked to their auth account.
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  application_id text not null unique,
  status text not null default 'Application Submitted',
  submitted_at timestamptz not null default now(),
  source text,
  track text,
  course text,
  batch text,
  schedule text,
  mode text default 'Online',
  city text,
  referral text,
  full_name text,
  guardian_name text,
  date_of_birth text,
  gender text,
  email text,
  phone text,
  whatsapp text,
  personal_city text,
  address text,
  qualification text,
  institution text,
  field_of_study text,
  completion_year text,
  student_status text,
  computer_proficiency text,
  programming_experience text,
  technologies text,
  previous_experience text,
  has_laptop text,
  internet_availability text,
  previous_course text,
  previous_course_details text,
  reason_for_joining text,
  expected_outcome text,
  career_goal text,
  weekly_commitment text,
  emergency_name text,
  emergency_relationship text,
  emergency_phone text,
  accurate boolean default true,
  policies boolean default true,
  false_info boolean default true,
  privacy boolean default true,
  portal_user_id uuid unique references auth.users(id) on delete set null,
  constraint enrollments_application_id_format check (application_id ~ '^MNT-[0-9]{4}-[A-Z0-9]{1,8}$')
);

-- Safe to re-run against a table created from the official website schema.
alter table public.enrollments add column if not exists portal_user_id uuid unique references auth.users(id) on delete set null;
create index if not exists enrollments_email_lower_idx on public.enrollments (lower(email));
create index if not exists enrollments_portal_user_idx on public.enrollments (portal_user_id) where portal_user_id is not null;

alter table public.enrollments enable row level security;
drop policy if exists "Enable insert for all users" on public.enrollments;
drop policy if exists "Enable select for all users" on public.enrollments;
drop policy if exists enrollments_public_submit on public.enrollments;
drop policy if exists enrollments_owner_or_admin_read on public.enrollments;
revoke all on table public.enrollments from public, anon, authenticated;
grant insert on table public.enrollments to anon;
grant select on table public.enrollments to authenticated;

create policy enrollments_public_submit on public.enrollments
  for insert to anon
  with check (
    portal_user_id is null
    and application_id ~ '^MNT-[0-9]{4}-[A-Z0-9]{1,8}$'
    and status = 'Application Submitted'
  );

create policy enrollments_owner_or_admin_read on public.enrollments
  for select to authenticated
  using (portal_user_id = (select auth.uid()) or public.current_role() = 'admin'::public.app_role);

-- Called only after Supabase confirms the applicant's email. The authenticated
-- user's verified email, official Application ID and active batch are checked
-- in one transaction before the profile and enrollment are linked.
create or replace function public.complete_student_registration(p_user_id uuid, p_application_id text, p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
  account_confirmed_at timestamptz;
  e public.enrollments%rowtype;
  chosen_batch public.batches%rowtype;
begin
  if p_user_id is null then
    raise exception 'User is required';
  end if;

  select lower(u.email), u.email_confirmed_at into account_email, account_confirmed_at
  from auth.users u where u.id = p_user_id;
  if account_email is null or account_confirmed_at is null then
    raise exception 'Verified account email is required';
  end if;

  select * into e from public.enrollments en
  where en.application_id = upper(trim(p_application_id))
  for update;
  if not found or lower(trim(coalesce(e.email, ''))) <> account_email then
    raise exception 'Enrollment does not match the verified email';
  end if;
  if e.portal_user_id is not null and e.portal_user_id <> p_user_id then
    raise exception 'Enrollment is already linked';
  end if;
  if lower(trim(coalesce(e.status, ''))) in ('rejected', 'cancelled', 'withdrawn') then
    raise exception 'Enrollment is not eligible';
  end if;

  select * into chosen_batch from public.batches b
  where b.id = p_batch_id and b.is_active = true;
  if not found then
    raise exception 'Choose an active batch';
  end if;

  if exists (select 1 from public.profiles p where p.id = p_user_id) then
    if not exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'student' and p.application_id = e.application_id) then
      raise exception 'This account already has a different portal profile';
    end if;
    update public.profiles set batch_id = chosen_batch.id where id = p_user_id;
  else
    insert into public.profiles (id, full_name, email, role, application_id, batch_id, phone, status)
    values (p_user_id, coalesce(nullif(trim(e.full_name), ''), account_email), account_email,
      'student'::public.app_role, e.application_id, chosen_batch.id, coalesce(e.phone, ''), 'active'::public.profile_status);
  end if;

  update public.enrollments set portal_user_id = p_user_id where id = e.id;
end;
$$;

revoke all on function public.complete_student_registration(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.complete_student_registration(uuid, text, uuid) to service_role;
