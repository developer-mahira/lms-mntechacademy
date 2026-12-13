# MN Tech Academy Portal

Role-based learning portal for MN Tech Academy. Built with Next.js App Router, TypeScript, Supabase Auth, Postgres, Row Level Security (RLS), and private Supabase Storage.

## Features

- **Student workspace:** dashboard, private enrollment profile, admin-assigned batch, upcoming/live class links, monthly fee receipt submission, payment history, attendance and status history.
- **Teacher workspace:** assigned batches only, roster for those batches, class schedule/link management, and attendance for assigned students.
- **Admin workspace:** academy overview, batch management, student/teacher/admin account management, linked student profile and official course/track corrections, course batch assignments, class scheduling, fee review, activity history, attendance correction/export.
- **Authentication:** separate student, teacher and admin sign-in; public registration can create only a student profile linked to an official enrollment. Teacher and additional admin accounts are provisioned by an admin; the first admin is seeded separately.
- **Persistent sessions:** auth cookies persist for one year and roll forward while the account is actively used; users can still end a session with **Log out**.
- **Interface:** MN Tech Academy branding, responsive mobile navigation, light/dark themes, and sidebar navigation that focuses the selected dashboard section.
- **Payments and attendance:** private receipt bucket, short-lived preview URLs, present/absent reports, admin attendance corrections, and class timestamps consistently displayed in Pakistan time (PKT). A later real class join changes an absent record to present.

## Requirements

- Node.js 20 or newer
- npm
- A Supabase project (the portal and official academy website should use the same project for shared enrollment identity)

## Supabase project setup

Use the Supabase project already configured for **MN Tech Academy Portal** as the shared database. Do not run the old official-website `supabase_schema.sql` unchanged: it grants anonymous users access to read all enrollment rows, including personal and emergency-contact details. The portal migration below creates the protected shared table and the registration-linking function.

In that project’s **SQL Editor**, run migrations 001–006 in order:

1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_table_grants.sql`
3. `supabase/migrations/003_private_batch_fees.sql`
4. `supabase/migrations/004_attendance_report.sql`
5. `supabase/migrations/005_manual_attendance_status.sql`
6. `supabase/migrations/006_shared_enrollments.sql`
7. `supabase/migrations/007_course_sequential_application_ids.sql`
8. `supabase/migrations/008_backdated_class_attendance.sql`

If earlier migrations have already been applied, run only the pending ones. Keep a database backup before applying production changes. `006_shared_enrollments.sql` creates `public.enrollments`, its owner/admin-only read policy, and `complete_student_registration`. For a fresh project, import/link any old enrollment records after 006, then run 007. On the already populated portal project, run 007 once as the next pending migration. It assigns course/year serial IDs, updates linked profile and Auth metadata IDs together, keeps a private old-to-new audit table, and installs the secure website submission RPC. Migration 008 ensures backdated completed classes include students currently assigned to that batch in both the student history and staff attendance report, even if their portal profiles were created later.

### Move existing enrollment records

Before changing the official website’s project URL:

1. Export the existing `public.enrollments` rows from its current Supabase project as CSV and keep a private backup.
2. Apply the portal migrations above. Import the CSV rows into the portal project’s `public.enrollments`, mapping the official fields by their existing column names. Leave the new `portal_user_id` empty for records that have not claimed a portal account.
3. Confirm the imported Application IDs are unique and that email/application ID pairs match the source records. To link existing portal student accounts when exactly one enrollment matches their email, run `scripts/link-existing-enrollments.sql` in the portal project. It intentionally skips emails with multiple enrollment records or conflicting IDs; review those cases manually before linking.
4. Run `007_course_sequential_application_ids.sql` only after imported enrollment records and existing portal links are present. Do not delete or pause the old project until signup, profile access, and enrollment submission work against the shared project.

Application IDs use `MN-YYYY-COURSE-####` (for example, `MN-2026-PY-0001`). Numbers increment independently by course and reset each year using Pakistan time; the course code keeps every ID unique across the academy. Migration 007 remaps existing enrollment IDs in submission order and updates each linked portal profile and Auth metadata. The old-to-new mapping is retained in `application_id_history` for admin audit. Students should use their newly assigned ID for signup and password recovery. Course catalogue content remains on the official website. Portal batches are separate operational records created and assigned by an admin.

Course code mapping: `FE` Frontend, `BE` Backend, `PY` Python & Automation, `AI` Data Science & AI, `3D` 3D Automation, `MB` Flutter/Mobile, `GD` Graphic Design, and `WP` WordPress. The same course/year counter is concurrency-safe, so simultaneous submissions cannot receive the same number. In 2027, the next submission starts in that course’s `MN-2027-<CODE>-...` series.

### Secure website enrollment inserts

The official Vite website uses only these public environment variables to submit enrollments to the shared project:

```env
VITE_SUPABASE_URL=https://YOUR_PORTAL_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PORTAL_PUBLISHABLE_OR_ANON_KEY
```

Update them in the website’s local environment and its hosting provider’s environment settings, then redeploy the website. Keep its other environment values. After migration 007, `src/services/enrollment.js` calls `submit_public_enrollment` and receives only the generated ID; the function inserts the private row server-side and never returns student details. Anonymous users cannot select or directly insert into the enrollment table. The public anon/publishable key is expected in a browser; never put a Supabase secret/service-role key in a `VITE_` variable or client code.

The official website’s `src/services/enrollment.js` calls the RPC only after migration 007 is applied. If you deploy a different checkout, copy this RPC-based implementation there before switching its environment. The portal project URL and anon key are not credentials for admin access.

## Portal environment

Copy `.env.example` to `.env.local` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PORTAL_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PORTAL_PUBLISHABLE_OR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_PORTAL_SECRET_OR_SERVICE_ROLE_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=use-a-long-unique-password
SEED_ADMIN_NAME=MN Tech Administrator
```

For production, set `NEXT_PUBLIC_SITE_URL` to the deployed portal origin. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only and out of browser code, public site variables, source control, screenshots, and chat. The service-role client bypasses RLS, so every server action using it must first enforce the appropriate role or verify the enrollment input.

Create the first admin:

```bash
npm run seed:admin
```

For the current local MVP, student account creation does not use confirmation emails or SMTP. Keep SMTP unconfigured. The server validates each student's official Application ID, matching enrollment email, eligible enrollment status, and selected active batch, then creates a confirmed Auth account and signs the student in immediately. No Supabase Auth email is sent. The `/auth/callback` route remains for any older pending confirmation links.

When the portal has an owned sending domain and custom SMTP is ready, switch signup back to email confirmation and add the local and production callback URLs under **Authentication → URL Configuration** before enabling the email flow.

`complete_student_registration` links the Auth account, portal profile, official Application ID, and active batch in one database transaction. The database function still requires a confirmed Auth email; the server marks the account confirmed only after checking the exact email stored on the official enrollment.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Student signup requires the exact official Application ID and enrollment email, an active admin-created portal batch, and a password. If the server checks match, the account is created and the student is signed in directly; this temporary MVP flow does not send an email. The login page's **Forgot password?** flow lets a student set a new password after the Application ID and enrollment email match the linked account. The student profile keeps the official Application ID and links to the enrollment. Students can open **My profile** to see their own submitted course, personal, education, technical, learning-goal, and emergency-contact fields. The database RLS policy limits enrollment reads to the linked student or an admin.

Staff sign in at `/teacher/login` and `/admin/login`. Admins create teacher and additional admin accounts and assign teacher batches from the Admin dashboard. Student accounts can only be created by linking to an official enrollment; teacher permissions are scoped to assigned batches. Student fee status is shared between that student and admins; teachers do not get fee access.

## Vercel deployment

1. Import the portal repository into Vercel.
2. Add the portal variables above to Vercel. Use the portal Supabase project’s URL, public key, and server-only secret.
3. Apply the pending migrations to the production project before routing users to the portal.
4. Set `NEXT_PUBLIC_SITE_URL` to the production portal URL and add the callback URL to Supabase Auth’s allowed redirects.
5. Seed the first admin with production credentials from a trusted local environment. Do not commit seed credentials.
6. Update the official website’s `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the same portal project, ensure enrollment inserts do not use `.select()`, then redeploy that site.
7. Test a new website enrollment, immediate Application ID/email-verified portal signup, student-only profile read, admin read, and rejection of anonymous/authenticated reads of other students’ records.

## Security and data behavior

- `public.enrollments` contains personal information and is protected by RLS. Anonymous website visitors can submit an enrollment but cannot read, update, or delete enrollment rows. Authenticated students can read only the row linked to their Auth user; admins can read all rows. Teachers receive no enrollment PII access through this policy.
- Enrollment ownership is stored in `enrollments.portal_user_id`. A unique constraint prevents one enrollment from being claimed by multiple portal accounts. Current signup matches Application ID + enrollment email server-side, then confirms the newly created Auth account without emailing. Password recovery checks that same Application ID/email pair and only updates the linked active student Auth account. These flows check the enrollment record but do not independently prove mailbox ownership; treat this as a temporary local/testing policy. When custom SMTP is ready, restore email confirmation and email-based password recovery before public production signup.
- Public site browsers use only the anon/publishable key. The service-role key is limited to server code. Never create a public `SELECT USING (true)` policy for `enrollments`.
- Existing website enrollment rows must be exported/imported before switching the website to the portal project. Changing environment variables does not copy data.
- Dashboard middleware refreshes Auth sessions; protected pages and server actions check the user profile’s role/status. Teachers see only their assigned batches and student rosters.
- Supabase Auth cookies use a persistent one-year max age, refreshed by middleware on dashboard visits. Review the Supabase project's Auth session lifetime settings if a shorter inactivity or absolute session limit is configured.
- Students cannot query class meeting links directly. `student_classes()` returns safe class fields; the join route checks the account, batch, class state, and current-month payment before recording attendance and redirecting to the meeting.
- Monthly fee periods use `Asia/Karachi`. Receipt screenshots accept JPG, PNG, and WEBP up to 10 MB, live in a private bucket, and use short-lived signed preview URLs.
- Attendance reports derive absent rows for completed classes, or upcoming classes one hour after their scheduled time. Admins can correct a row; an actual subsequent join marks it present again. CSV export supports date, batch, student, and class filters and guards against spreadsheet formula injection.
- Login attempts are rate-limited per email. Staff roles cannot be selected or claimed through student signup; admins create staff accounts from the protected dashboard.

## Main folders

```text
src/app/                  Pages, server actions, callback and API handlers
src/components/           Shared dashboard, navigation and form components
src/lib/                  Auth, validation, date helpers and Supabase clients
supabase/migrations/      Database schema, RLS, attendance and shared enrollment
scripts/                  First administrator seed utility
```

## Maintenance notes

- Add database changes as a new numbered migration; do not silently edit an already-applied production migration.
- Keep `public.enrollments` field names aligned with the official website’s `buildInsertPayload()` in `src/services/enrollment.js`.
- If the official enrollment form adds a field, add it to the table migration, its insert payload, and the Student **My profile** view. Keep private fields out of public `SELECT` policies.
- Student account edits update both the portal profile and the linked official enrollment. Assigning a portal batch also synchronizes the enrollment course, track, and requested batch; existing payment records retain their original payment batch for financial history, while the admin fee view labels the student's current batch separately.
- If changing student claim logic, preserve server-side enrollment checks and the atomic `complete_student_registration` call; client-side validation alone is not an authorization boundary. If email confirmation is restored, require a verified Auth email before linking the enrollment.
- Course descriptions and public admission offerings live in the official website’s `src/data/courses.js`. Portal batches are created separately by admins and are used for student access, teachers, classes, fees, and attendance.
