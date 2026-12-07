-- Monthly tuition is private to students and admins.
-- Keep it out of the authenticated PostgREST role; server components and actions
-- fetch it with the server-only service-role client after checking the user role.
revoke select on table public.batches from anon, authenticated;
grant select (id, name, description, teacher_id, is_active) on table public.batches to authenticated;
