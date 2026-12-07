import Link from 'next/link';
import { registerStudent } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { AuthShowcase } from '@/components/auth-showcase';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

export default async function Signup({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const configured = hasSupabaseConfig();
  let batches: { id: string; name: string }[] | null = null;
  let batchLoadFailed = false;
  let batchPermissionDenied = false;

  if (configured) {
    try {
      const result = await createAdminClient()
        .from('batches')
        .select('id,name')
        .eq('is_active', true)
        .order('name');
      batches = result.data;
      batchLoadFailed = Boolean(result.error);
      batchPermissionDenied = result.error?.code === '42501';
    } catch {
      batchLoadFailed = true;
    }
  }

  return (
    <main className="auth-shell">
      <AuthShowcase
        eyebrow="Practical technology training for your next step"
        lead="Start building"
        accent="your tech"
        tail="future."
        description="Verify your official enrollment details to activate your student portal, view your batch schedule, and join live classes."
      />

      <section className="auth-main">
        <div className="auth-topbar">
          <div className="mobile-brand">
            <Brand surface="auto" />
          </div>
          <ThemeToggle />
        </div>

        <div className="auth-card-wrap">
          <div className="auth-card">
            <span className="eyebrow">Student Registration</span>
            <h2>Create your account</h2>
            <p className="muted">
              Enter your official Application ID and enrollment email. Once verified, set a password to access your portal immediately.
            </p>

            {searchParams.error === 'verification' && (
              <p className="alert error">
                Your verification link could not be verified or has expired. Please try signing up again or contact an academy administrator.
              </p>
            )}

            {searchParams.error === 'link' && (
              <p className="alert error">
                Your account was verified, but your enrollment could not be linked. Please contact an administrator to confirm your Application ID and active batch.
              </p>
            )}

            {!configured ? (
              <p className="alert error">
                Portal setup is incomplete. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to .env.local, then restart the app.
              </p>
            ) : batchPermissionDenied ? (
              <p className="alert error">
                Database access to the batches table was denied. Run <code>supabase/migrations/002_table_grants.sql</code> in the SQL Editor and refresh this page.
              </p>
            ) : batchLoadFailed ? (
              <p className="alert error">
                Database connection is unavailable. Run the SQL migrations and verify your Supabase environment keys.
              </p>
            ) : batches?.length ? (
              <ActionForm
                action={registerStudent}
                className="form-stack"
                submitLabel="Create student account"
              >
                <label>
                  Official Application ID
                  <input
                    name="application_id"
                    autoComplete="off"
                    maxLength={20}
                    placeholder="MNT-2026-ABC123"
                    required
                  />
                </label>
                <label>
                  Enrollment email
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    placeholder="you@example.com"
                    required
                  />
                </label>
                <label>
                  Choose your batch
                  <select name="batch_id" defaultValue="" required>
                    <option value="" disabled>
                      Select an active batch
                    </option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="Create a strong password"
                    required
                  />
                  <small>At least 10 characters.</small>
                </label>
                <label>
                  Confirm password
                  <input
                    name="confirm_password"
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="Re-enter your password"
                    required
                  />
                </label>
              </ActionForm>
            ) : (
              <p className="alert error">
                No active batches are currently available. Please ask an administrator to create or activate a batch, then refresh this page.
              </p>
            )}

            <p className="auth-foot">
              Already registered? <Link href="/login">Sign in</Link>
            </p>
            <p className="auth-foot">
              Staff sign-in: <Link href="/teacher/login">Teacher</Link> ·{' '}
              <Link href="/admin/login">Admin</Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
