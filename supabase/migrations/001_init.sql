-- MN Tech Academy Portal: apply once in the Supabase SQL editor.
create extension if not exists pgcrypto;
create type public.app_role as enum ('admin','teacher','student');
create type public.profile_status as enum ('active','suspended');
create type public.class_status as enum ('upcoming','live','completed');
create type public.payment_status as enum ('pending','approved','rejected');

create table public.batches (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  description text not null default '', teacher_id uuid references auth.users(id) on delete set null,
  monthly_fee numeric(10,2) not null default 0 check (monthly_fee >= 0), is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade, full_name text not null, email text not null unique,
  role public.app_role not null default 'student', application_id text unique,
  batch_id uuid references public.batches(id) on delete set null, phone text not null default '',
  status public.profile_status not null default 'active', force_password_change boolean not null default false,
  allow_class_links boolean default null, created_at timestamptz not null default now(),
  constraint student_application_id check (role <> 'student' or application_id is not null)
);
alter table public.batches add constraint batches_teacher_fk foreign key (teacher_id) references public.profiles(id) on delete set null;
create table public.classes (
  id uuid primary key default gen_random_uuid(), batch_id uuid not null references public.batches(id) on delete cascade,
  title text not null, scheduled_at timestamptz not null, meeting_link text not null,
  status public.class_status not null default 'upcoming', created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.attendance (
  id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade, joined_at timestamptz not null default now(),
  unique(class_id, student_id)
);
create table public.fee_payments (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.profiles(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete restrict, month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount numeric(10,2) not null check (amount >= 0), screenshot_path text not null,
  status public.payment_status not null default 'pending', admin_note text not null default '', reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz, created_at timestamptz not null default now(), unique(student_id, batch_id, month)
);
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null,
  action text not null, meta jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.login_attempts (email text primary key, attempts integer not null default 0, window_started timestamptz not null default now(), locked_until timestamptz);
create table public.application_counters (year integer primary key, last_value integer not null);
alter table public.application_counters enable row level security;
create or replace function public.next_application_id() returns text language plpgsql security definer set search_path = '' as $$
declare y integer := extract(year from (now() at time zone 'Asia/Karachi')); n integer;
begin insert into public.application_counters as ac(year,last_value) values(y,1) on conflict(year) do update set last_value=ac.last_value+1 returning last_value into n; return 'MN-'||y::text||'-'||lpad(n::text,greatest(4,length(n::text)),'0'); end $$;
create index profiles_batch_role_idx on public.profiles(batch_id, role, status);
create index classes_batch_scheduled_idx on public.classes(batch_id, scheduled_at desc);
create index attendance_student_idx on public.attendance(student_id, joined_at desc);
create index payments_status_month_idx on public.fee_payments(status, month, batch_id);
create index activity_created_idx on public.activity_logs(created_at desc);

create or replace function public.current_role() returns public.app_role language sql stable security definer set search_path = '' as $$ select role from public.profiles where id = (select auth.uid()) and status='active' $$;
create or replace function public.is_batch_teacher(target_batch uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.batches b join public.profiles p on p.id=b.teacher_id and p.status='active' where b.id = target_batch and b.teacher_id = (select auth.uid())) $$;
create or replace function public.consume_login_attempt(target_email text) returns boolean language plpgsql security definer set search_path = '' as $$
declare a public.login_attempts%rowtype;
begin
 insert into public.login_attempts(email) values (lower(target_email)) on conflict do nothing;
 select * into a from public.login_attempts where email=lower(target_email) for update;
 if a.locked_until is not null and a.locked_until > now() then return false; end if;
 if a.window_started < now() - interval '15 minutes' then update public.login_attempts set attempts=0, window_started=now(), locked_until=null where email=lower(target_email); end if;
 return true;
end $$;
create or replace function public.record_login_failure(target_email text) returns void language plpgsql security definer set search_path = '' as $$
begin insert into public.login_attempts(email,attempts) values(lower(target_email),1) on conflict(email) do update set attempts=case when login_attempts.window_started < now()-interval '15 minutes' then 1 else login_attempts.attempts+1 end, window_started=case when login_attempts.window_started < now()-interval '15 minutes' then now() else login_attempts.window_started end, locked_until=case when (case when login_attempts.window_started < now()-interval '15 minutes' then 1 else login_attempts.attempts+1 end) >= 8 then now()+interval '15 minutes' else null end; end $$;
create or replace function public.clear_login_attempt(target_email text) returns void language sql security definer set search_path = '' as $$ delete from public.login_attempts where email=lower(target_email) $$;
revoke all on function public.next_application_id() from public,anon,authenticated;
grant execute on function public.next_application_id() to service_role;
revoke all on function public.consume_login_attempt(text),public.record_login_failure(text),public.clear_login_attempt(text) from public,anon,authenticated;
grant execute on function public.consume_login_attempt(text),public.record_login_failure(text),public.clear_login_attempt(text) to service_role;
revoke all on function public.current_role(),public.is_batch_teacher(uuid) from public,anon;
grant execute on function public.current_role(),public.is_batch_teacher(uuid) to authenticated;

alter table public.profiles enable row level security; alter table public.batches enable row level security;
alter table public.classes enable row level security; alter table public.attendance enable row level security;
alter table public.fee_payments enable row level security; alter table public.activity_logs enable row level security;
alter table public.login_attempts enable row level security;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all privileges on all tables in schema public to service_role;
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges for role postgres in schema public grant all privileges on tables to service_role;
create or replace function public.student_classes() returns table(id uuid,batch_id uuid,title text,scheduled_at timestamptz,status public.class_status) language sql stable security definer set search_path = '' as $$
 select c.id,c.batch_id,c.title,c.scheduled_at,c.status from public.classes c join public.profiles p on p.id=(select auth.uid()) and p.batch_id=c.batch_id and p.role='student' and p.status='active' order by c.scheduled_at;
$$;
revoke all on function public.student_classes() from public,anon;
grant execute on function public.student_classes() to authenticated;
create or replace function public.student_attendance_summary() returns table(attended bigint,total bigint) language sql stable security definer set search_path = '' as $$
 select count(a.id),count(c.id) from public.profiles p left join public.classes c on c.batch_id=p.batch_id and c.scheduled_at<=now() left join public.attendance a on a.class_id=c.id and a.student_id=p.id where p.id=(select auth.uid()) and p.role='student' and p.status='active';
$$;
revoke all on function public.student_attendance_summary() from public,anon;
grant execute on function public.student_attendance_summary() to authenticated;
create policy "profile self or admin or batch teacher" on public.profiles for select to authenticated using (id=(select auth.uid()) or public.current_role()='admin' or (role='student' and public.is_batch_teacher(batch_id)));
create policy "admins manage profiles" on public.profiles for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "batch visibility" on public.batches for select to authenticated using (public.current_role()='admin' or public.is_batch_teacher(batches.id) or (public.current_role()='student' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.batch_id=batches.id)));
create policy "admins manage batches" on public.batches for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
-- Students use student_classes(), which deliberately omits meeting_link.
create policy "class visibility" on public.classes for select to authenticated using (public.current_role()='admin' or public.is_batch_teacher(batch_id));
create policy "teachers manage assigned classes" on public.classes for all to authenticated using(public.current_role()='admin' or public.is_batch_teacher(batch_id)) with check(public.current_role()='admin' or public.is_batch_teacher(batch_id));
create policy "attendance visibility" on public.attendance for select to authenticated using (student_id=(select auth.uid()) or public.current_role()='admin' or exists(select 1 from public.classes c where c.id=class_id and public.is_batch_teacher(c.batch_id)));
create policy "admins manage attendance" on public.attendance for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "fee visibility" on public.fee_payments for select to authenticated using(student_id=(select auth.uid()) or public.current_role()='admin');
create policy "admins manage payments" on public.fee_payments for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "admins read activity" on public.activity_logs for select to authenticated using(public.current_role()='admin');
create policy "admins manage activity" on public.activity_logs for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');

insert into public.batches(name,description,monthly_fee) values
 ('Frontend Development','Build responsive interfaces with modern web technologies.',0),
 ('Backend Development','Design APIs, databases and production backends.',0),
 ('Python & Automation','Learn Python and automate everyday workflows.',0)
on conflict(name) do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('fee-screenshots','fee-screenshots',false,10485760,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy "students read own fee screenshots" on storage.objects for select to authenticated using(bucket_id='fee-screenshots' and (storage.foldername(name))[1]=(select auth.uid())::text and public.current_role()='student');
create policy "students upload own fee screenshots" on storage.objects for insert to authenticated with check(bucket_id='fee-screenshots' and (storage.foldername(name))[1]=(select auth.uid())::text and public.current_role()='student');
create policy "admins read fee screenshots" on storage.objects for select to authenticated using(bucket_id='fee-screenshots' and public.current_role()='admin');
