-- One row per enrolled student and completed class. A class is finalized when
-- an admin/teacher marks it Completed, or one hour after its scheduled start
-- if it was never marked Live. A real join record always wins as Present.
create index if not exists classes_attendance_due_idx
  on public.classes (scheduled_at desc)
  where status in ('upcoming', 'completed');

create or replace function public.attendance_report(p_limit integer default 250)
returns table (
  class_id uuid,
  student_id uuid,
  class_title text,
  batch_id uuid,
  batch_name text,
  student_name text,
  application_id text,
  scheduled_at timestamptz,
  attendance_status text,
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with viewer as materialized (
    select (select auth.uid()) as user_id, public.current_role() as role
  ), eligible_classes as materialized (
    select c.id, c.title, c.batch_id, c.scheduled_at
    from public.classes c
    join public.batches b on b.id = c.batch_id
    cross join viewer v
    where c.scheduled_at <= now()
      and (c.status = 'completed' or (c.status = 'upcoming' and c.scheduled_at <= now() - interval '1 hour'))
      and (
        v.role = 'admin'::public.app_role
        or (v.role = 'teacher'::public.app_role and b.teacher_id = v.user_id)
        or (v.role = 'student'::public.app_role and exists (
          select 1 from public.profiles me where me.id = v.user_id and me.batch_id = c.batch_id
        ))
      )
    order by c.scheduled_at desc
    limit least(greatest(p_limit, 1), 10000)
  )
  select
    c.id,
    p.id,
    c.title,
    c.batch_id,
    b.name,
    p.full_name,
    p.application_id,
    c.scheduled_at,
    case when a.id is null then 'absent' else 'present' end,
    a.joined_at
  from eligible_classes c
  join public.batches b on b.id = c.batch_id
  join public.profiles p
    on p.batch_id = c.batch_id
   and p.role = 'student'
   and p.created_at <= c.scheduled_at
  cross join viewer v
  left join public.attendance a
    on a.class_id = c.id
   and a.student_id = p.id
  where v.role = 'admin'::public.app_role
     or (v.role = 'teacher'::public.app_role and b.teacher_id = v.user_id)
     or (v.role = 'student'::public.app_role and p.id = v.user_id)
  order by c.scheduled_at desc, p.full_name
  limit least(greatest(p_limit, 1), 10000);
$$;

revoke all on function public.attendance_report(integer) from public, anon;
grant execute on function public.attendance_report(integer) to authenticated;
