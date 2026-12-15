-- Retire enrollment questions removed from the academy application form:
-- learning track, duplicate application city, previous development experience,
-- and previous programming course/details. Dropping these columns also removes
-- historical answers from linked student profiles, as requested.
begin;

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
    application_id, status, submitted_at, source, course, batch, schedule, mode, referral,
    full_name, guardian_name, date_of_birth, gender, email, phone, whatsapp, personal_city, address,
    qualification, institution, field_of_study, completion_year, student_status, computer_proficiency,
    programming_experience, technologies, has_laptop, internet_availability, reason_for_joining,
    expected_outcome, career_goal, weekly_commitment, emergency_name, emergency_relationship,
    emergency_phone, accurate, policies, false_info, privacy
  ) values (
    app_id, 'Application Submitted', now(), 'MN Tech Academy enrollment portal', course_value,
    nullif(trim(p_payload->>'batch'), ''), nullif(trim(p_payload->>'schedule'), ''),
    coalesce(nullif(trim(p_payload->>'mode'), ''), 'Online'), nullif(trim(p_payload->>'referral'), ''),
    full_name_value, nullif(trim(p_payload->>'guardian_name'), ''),
    nullif(trim(p_payload->>'date_of_birth'), ''), nullif(trim(p_payload->>'gender'), ''), email_value,
    nullif(trim(p_payload->>'phone'), ''), nullif(trim(p_payload->>'whatsapp'), ''),
    nullif(trim(p_payload->>'personal_city'), ''), nullif(trim(p_payload->>'address'), ''),
    nullif(trim(p_payload->>'qualification'), ''), nullif(trim(p_payload->>'institution'), ''),
    nullif(trim(p_payload->>'field_of_study'), ''), nullif(trim(p_payload->>'completion_year'), ''),
    nullif(trim(p_payload->>'student_status'), ''), nullif(trim(p_payload->>'computer_proficiency'), ''),
    nullif(trim(p_payload->>'programming_experience'), ''), nullif(trim(p_payload->>'technologies'), ''),
    nullif(trim(p_payload->>'has_laptop'), ''), nullif(trim(p_payload->>'internet_availability'), ''),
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

revoke all on function public.submit_public_enrollment(jsonb) from public, anon, authenticated;
grant execute on function public.submit_public_enrollment(jsonb) to anon;

alter table public.enrollments
  drop column if exists track,
  drop column if exists city,
  drop column if exists previous_experience,
  drop column if exists previous_course,
  drop column if exists previous_course_details;

commit;
