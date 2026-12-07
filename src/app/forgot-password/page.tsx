import Link from 'next/link';
import { resetStudentPassword } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { AuthShowcase } from '@/components/auth-showcase';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';

export default function ForgotPassword() {
  return (
    <main className="auth-shell">
      <AuthShowcase
        eyebrow="Account Recovery"
        lead="Securely recover"
        accent="your portal"
        tail="access."
        description="Verify your official Application ID and enrollment email to set a new password and get right back to your classes."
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
            <span className="eyebrow">Student Account Recovery</span>
            <h2>Forgot password?</h2>
            <p className="muted">
              Enter your official Application ID and enrollment email. Once verified, you can set a new password right away.
            </p>
            <p className="alert recovery-note">
              Both your Application ID and enrollment email must match your official academy record.
            </p>

            <ActionForm
              action={resetStudentPassword}
              className="form-stack"
              submitLabel="Update password"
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
                New password
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  placeholder="Enter new password"
                  required
                />
                <small>At least 10 characters.</small>
              </label>
              <label>
                Confirm new password
                <input
                  name="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  placeholder="Re-enter new password"
                  required
                />
              </label>
            </ActionForm>

            <p className="auth-foot">
              Remembered your password? <Link href="/login">Back to sign in</Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
