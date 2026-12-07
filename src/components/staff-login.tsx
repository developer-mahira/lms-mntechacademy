import Link from 'next/link';
import { AuthShowcase } from '@/components/auth-showcase';
import { AuthSubmitButton } from '@/components/auth-submit-button';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';

type StaffRole = 'Admin' | 'Teacher';

export function StaffLogin({
  role,
  action,
  error,
  noAdmin = false,
}: {
  role: StaffRole;
  action: (formData: FormData) => void | Promise<void>;
  error?: string;
  noAdmin?: boolean;
}) {
  const dashboard = role === 'Admin' ? 'admin' : 'teacher';

  return (
    <main className="auth-shell">
      <AuthShowcase
        eyebrow={`${role} Access`}
        lead={role === 'Admin' ? 'Lead and manage' : 'Guide students to'}
        accent={role === 'Admin' ? 'your entire' : 'real-world'}
        tail={role === 'Admin' ? 'academy.' : 'mastery.'}
        description={
          role === 'Admin'
            ? 'Oversee student enrollments, verify monthly fee receipts, assign instructors, and monitor attendance records.'
            : 'Manage your assigned batches, schedule live sessions, and review student class attendance in one place.'
        }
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
            <span className="eyebrow">{role} Portal</span>
            <h2>{role} sign in</h2>
            <p className="muted">
              Use the academy email and password assigned to your {role.toLowerCase()} account.
            </p>

            {error === 'setup' ? (
              <p className="alert error">
                Portal setup is incomplete. Please verify your Supabase environment variables.
              </p>
            ) : (
              error && (
                <p className="alert error">
                  Sign in failed. Please check your email, password, role, and account status.
                </p>
              )
            )}

            {role === 'Admin' && noAdmin && (
              <p className="alert error">
                No administrator account exists yet. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env.local and run <code>npm run seed:admin</code>.
              </p>
            )}

            <form action={action} className="form-stack">
              <label>
                {role} email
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
              <AuthSubmitButton pendingLabel="Signing in…">
                Sign in to {dashboard} portal <span aria-hidden="true">→</span>
              </AuthSubmitButton>
            </form>

            <p className="auth-foot">
              Student? <Link href="/login">Student sign in</Link>
            </p>
            <p className="auth-foot">
              {role === 'Teacher'
                ? 'Need a teacher account? Ask an academy administrator to create one.'
                : 'Administrator accounts are provisioned securely by the academy.'}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
