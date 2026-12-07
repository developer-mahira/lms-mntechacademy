import { changePassword } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { Brand } from '@/components/brand';
import { getProfile } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function ChangePassword() {
  const p = await getProfile();
  if (!p) redirect('/login');

  return (
    <main className="center-page">
      <section className="panel state-card">
        <Brand surface="auto" />
        <ActionForm
          action={changePassword}
          className="form-stack"
          submitLabel="Save password"
        >
          <span className="eyebrow">Secure Your Account</span>
          <h2>Set a new password</h2>
          <p className="muted">
            Your temporary password must be replaced before continuing to your portal.
          </p>
          <label>
            New password
            <input
              name="password"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              placeholder="At least 10 characters"
            />
          </label>
          <label>
            Confirm new password
            <input
              name="confirm_password"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              placeholder="Enter the same password again"
            />
          </label>
        </ActionForm>
      </section>
    </main>
  );
}
