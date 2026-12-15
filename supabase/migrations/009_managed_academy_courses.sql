begin;

create table if not exists public.academy_courses (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  course_code text not null unique check (course_code ~ '^[A-Z0-9]{2,4}$'),
  title text not null unique,
  short_title text not null,
  duration text not null,
  category text not null,
  visual text not null default '✦',
  short_description text not null,
  suitable_for text not null default '',
  skills jsonb not null default '[]'::jsonb,
  technologies jsonb not null default '[]'::jsonb,
  outcome text not null default '',
  modules jsonb not null default '[]'::jsonb,
  admissions_open boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.academy_courses enable row level security;
revoke all on public.academy_courses from public, anon, authenticated;
grant all on public.academy_courses to service_role;
grant select on public.academy_courses to anon, authenticated;
drop policy if exists academy_courses_public_read on public.academy_courses;
create policy academy_courses_public_read on public.academy_courses
  for select to anon, authenticated using (is_active);

insert into public.academy_courses
  (id, course_code, title, short_title, duration, category, visual, short_description,
   suitable_for, skills, technologies, outcome, modules, sort_order)
values
  ('frontend-development','FE','Frontend Development','Frontend','6 Months','Development','⌘','Build modern websites that look great and work smoothly on every screen.','Beginners who want to create websites and user interfaces.','["Responsive websites","User interfaces","Portfolio projects"]','["HTML","CSS","JavaScript","React"]','Build and publish websites you can confidently show to clients or employers.','[["Web foundations","Learn how pages are structured and styled."],["JavaScript basics","Make websites interactive and useful."],["React interfaces","Build modern pages with reusable parts."],["Projects & portfolio","Create and publish work you can share."]]','01'),
  ('backend-development','BE','Backend Development','Backend','6 Months','Development','◫','Learn how apps store data, handle users, and work behind the scenes.','Students who enjoy problem solving and how applications work.','["APIs","Databases","Server logic"]','["Node.js","Express","MongoDB","APIs"]','Build the secure server side of real applications.','[["Backend basics","Understand how servers and APIs work."],["Build APIs","Create routes that connect apps and data."],["Work with data","Store, find, and update information safely."],["Complete backend project","Build a working backend from start to finish."]]','02'),
  ('full-stack-development','FS','Full Stack Development','Full Stack','10 Months','Development','◈','Learn to build complete websites and apps from frontend to backend.','Students who want to become complete web developers.','["Frontend","Backend","Deployment"]','["React","Node.js","MongoDB","Git"]','Plan, build, and publish full web applications independently.','[["Web foundations","Start with HTML, CSS, and JavaScript."],["Build the frontend","Create clear, responsive React interfaces."],["Build the backend","Add APIs, users, and data."],["Launch your app","Deploy a complete project online."]]','03'),
  ('python-automation-development','PY','Python & Automation Development','Python & Automation','6 Months','Automation','↻','Use Python to solve everyday problems and automate repetitive work.','Beginners interested in practical programming and automation.','["Python basics","Automation","Problem solving"]','["Python","Scripts","APIs","Data"]','Create useful scripts and automation tools for real tasks.','[["Python basics","Write clear programs from the beginning."],["Work with data","Read, organize, and use information."],["Automate tasks","Save time with practical scripts."],["Build useful tools","Turn ideas into working projects."]]','04'),
  ('data-science-ai','AI','Data Science & AI','Data Science & AI','10 Months','AI & Data','✦','Learn to understand data and build useful AI-powered projects.','Students curious about data, AI, and smart digital tools.','["Data analysis","AI concepts","Practical projects"]','["Python","Data tools","Machine Learning","AI"]','Use data and AI tools to solve practical problems.','[["Data basics","Understand what data can tell you."],["Python for data","Use code to explore information."],["AI concepts","Learn how modern AI tools work."],["Data project","Present a useful data or AI project."]]','05'),
  ('3d-automation','3D','3D Automation','3D Automation','6 Months','3D','◇','Create 3D work and learn practical ways to make the workflow faster.','Creative learners who want to combine design and technology.','["3D workflow","Automation","Creative projects"]','["3D tools","Automation","Workflows","Projects"]','Create polished 3D work with a more efficient process.','[["3D foundations","Start with core 3D concepts and tools."],["Build scenes","Create objects, layouts, and visuals."],["Automate workflows","Make repetitive creative work faster."],["Showcase project","Present a finished 3D project."]]','06'),
  ('mobile-application-development-flutter','MB','Mobile Application Development with Flutter','Flutter','6 Months','Mobile','▣','Build mobile apps for Android and iPhone from one codebase.','Students who want to create useful mobile applications.','["Mobile UI","App logic","App projects"]','["Flutter","Dart","Firebase","APIs"]','Build and publish mobile app projects for your portfolio.','[["Mobile app basics","Understand how mobile apps are planned."],["Flutter UI","Build clean screens for real users."],["Add app features","Connect data, forms, and useful actions."],["Publish your project","Prepare an app you can demonstrate."]]','07'),
  ('graphic-designing','GD','Graphic Designing','Graphic Design','6 Months','Design','◆','Learn to create eye-catching visuals, brand identities, and digital designs.','Creative learners who want to design for brands, social media, and print.','["Visual design","Branding","Portfolio projects"]','["Photoshop","Illustrator","Canva","Figma"]','Design professional graphics and build a strong creative portfolio.','[["Design foundations","Learn color, layout, and typography basics."],["Digital tools","Master industry-standard design software."],["Branding & identity","Create logos and complete brand kits."],["Portfolio project","Design and present a finished creative project."]]','08'),
  ('wordpress-development','WP','WordPress Development','WordPress','4 Months','Development','❖','Build and customize professional websites using WordPress, from themes to plugins.','Beginners who want to launch client-ready websites fast.','["Theme customization","Plugin development","Website deployment"]','["WordPress","PHP","MySQL","Elementor"]','Design, build, and launch complete WordPress websites for clients or your own business.','[["WordPress foundations","Understand how WordPress sites are structured and managed."],["Themes & customization","Customize themes and build responsive layouts visually."],["Plugins & functionality","Add forms, e-commerce, and custom features with plugins."],["Launch a live site","Deploy a complete WordPress website you can showcase."]]','09')
on conflict (id) do nothing;

create or replace function public.application_course_code(p_course text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  course_name text := lower(trim(coalesce(p_course, '')));
  managed_code text;
begin
  select course_code into managed_code
  from public.academy_courses
  where lower(title) = course_name and is_active = true;
  if managed_code is not null then return managed_code; end if;
  if course_name like '%frontend%' then return 'FE';
  elsif course_name like '%backend%' then return 'BE';
  elsif course_name like '%3d%' then return '3D';
  elsif course_name like '%python%' or course_name like '%automation%' then return 'PY';
  elsif course_name like '%data science%' or course_name like '%artificial intelligence%' or course_name = 'data-science-ai' then return 'AI';
  elsif course_name like '%flutter%' or course_name like '%mobile application%' then return 'MB';
  elsif course_name like '%graphic%' then return 'GD';
  elsif course_name like '%wordpress%' then return 'WP';
  end if;
  return 'OT';
end;
$$;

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
  if not exists (select 1 from public.academy_courses c where c.title = course_value and c.is_active and c.admissions_open) then
    raise exception 'Admissions for this course are closed. Please choose another open course.';
  end if;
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

revoke all on function public.application_course_code(text) from public;
revoke all on function public.submit_public_enrollment(jsonb) from public, anon, authenticated;
grant execute on function public.submit_public_enrollment(jsonb) to anon;

commit;
