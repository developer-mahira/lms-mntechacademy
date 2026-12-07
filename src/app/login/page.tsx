import Link from 'next/link';
import { loginStudent } from '@/app/actions';
import { AuthShowcase } from '@/components/auth-showcase';
import { AuthSubmitButton } from '@/components/auth-submit-button';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';

export const dynamic = 'force-dynamic';

export default function Login({
  searchParams,
}: {
  searchParams: { error?: string; tab?: string; registered?: string };
}) {
  const staffPicker = searchParams.tab === 'staff';

  return (
    <main className="auth-shell">
      <AuthShowcase
        eyebrow="Practical technology training for your next step"
        lead="Learn to build"
        accent="real digital"
        tail="products."
        description="Access your live classes, track attendance, and manage your academic progress — all in one official academy portal."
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
            <span className="eyebrow">Portal Access</span>
            <h2>{staffPicker ? 'Staff portal' : 'Welcome back'}</h2>
            <p className="muted">
              {staffPicker
                ? 'Choose the sign-in portal assigned to your academy role.'
                : 'Sign in with the email and password you used when creating your student account.'}
            </p>

            {searchParams.error === 'setup' ? (
              <p className="alert error">
                Portal setup is incomplete. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to .env.local, then restart the app.
              </p>
            ) : (
              searchParams.error && (
                <p className="alert error">
                  Incorrect email or password, or your account is currently inactive.
                </p>
              )
            )}

            {searchParams.registered && (
              <p className="alert success">
                Account created successfully. Sign in using your registered email and password.
              </p>
            )}

            <div className="auth-tabs">
              <Link className={!staffPicker ? 'selected' : ''} href="/login">
                Student
              </Link>
              <Link className={staffPicker ? 'selected' : ''} href="/login?tab=staff">
                Teacher / Admin
              </Link>
            </div>

            {staffPicker ? (
              <div className="form-stack">
                <Link className="button primary" href="/teacher/login">
                  Teacher sign in <span aria-hidden="true">→</span>
                </Link>
                <Link className="button primary" href="/admin/login">
                  Admin sign in <span aria-hidden="true">→</span>
                </Link>
                <p className="muted">
                  Teacher and Administrator accounts cannot be created through public signup. An academy administrator must create or activate them.
                </p>
              </div>
            ) : (
              <form action={loginStudent} className="form-stack">
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                    minLength={8}
                  />
                </label>
                <p className="auth-foot forgot-link">
                  <Link href="/forgot-password">Forgot password?</Link>
                </p>
                <AuthSubmitButton pendingLabel="Signing in…">
                  Sign in <span aria-hidden="true">→</span>
                </AuthSubmitButton>
                <p className="auth-foot">
                  New student? <Link href="/signup">Create your account</Link>
                </p>
              </form>
            )}

            <p className="auth-foot">
              Need help signing in?{' '}
              <a href="mailto:hello@mntechacademy.com">Contact your academy</a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
