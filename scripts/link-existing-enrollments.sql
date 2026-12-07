-- Run in the portal project's SQL Editor only after importing website rows.
-- Links old portal student accounts when one (and only one) enrollment matches
-- their email. Ambiguous/multiple applications are intentionally left untouched.
begin;

with unique_email_enrollments as materialized (
  select lower(trim(email)) as normalized_email, min(id::text)::uuid as enrollment_id
  from public.enrollments
  where nullif(trim(email), '') is not null
  group by lower(trim(email))
  having count(*) = 1
), candidates as materialized (
  select e.id as enrollment_id, p.id as user_id, e.application_id, e.full_name, e.phone
  from unique_email_enrollments u
  join public.enrollments e on e.id = u.enrollment_id
  join public.profiles p on lower(trim(p.email)) = u.normalized_email
  where p.role = 'student'
    and p.status = 'active'
    and e.portal_user_id is null
    and lower(trim(coalesce(e.status, ''))) not in ('rejected', 'cancelled', 'withdrawn')
    and not exists (
      select 1 from public.profiles other
      where other.application_id = e.application_id and other.id <> p.id
    )
), claimed as (
  update public.enrollments e
  set portal_user_id = c.user_id
  from candidates c
  where e.id = c.enrollment_id and e.portal_user_id is null
  returning e.portal_user_id, e.application_id, e.full_name, e.phone
)
update public.profiles p
set application_id = c.application_id,
    full_name = coalesce(nullif(trim(c.full_name), ''), p.full_name),
    phone = coalesce(c.phone, p.phone)
from claimed c
where p.id = c.portal_user_id and p.role = 'student';

commit;
