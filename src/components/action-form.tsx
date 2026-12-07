'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';

type Result = {
  success?: boolean;
  error?: string;
  message?: string;
  redirectTo?: string;
  credentials?: {
    email: string;
    password: string;
    application_id: string | null;
  };
};

export function ActionForm({
  action,
  children,
  className,
  submitLabel = 'Save changes',
  compact = false,
  confirmMessage,
}: {
  action: (data: FormData) => Promise<Result | void>;
  children: ReactNode;
  className?: string;
  submitLabel?: string;
  compact?: boolean;
  confirmMessage?: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'success' | 'error'>('error');
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<Result['credentials']>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (confirmMessage && !window.confirm(confirmMessage)) return;

    setBusy(true);
    setMessage('');
    setCredentials(undefined);

    try {
      const result = await action(new FormData(form));
      if (result?.error) {
        setStatus('error');
        setMessage(result.error);
      } else if (result?.credentials) {
        setStatus('success');
        setCredentials(result.credentials);
        setMessage(result.message || 'Credentials generated. Share them securely with the account holder.');
        form.reset();
      } else if (result?.success) {
        setStatus('success');
        setMessage(result.message || 'Saved successfully.');
        form.reset();
        if (result.redirectTo) {
          router.replace(result.redirectTo);
          router.refresh();
        }
      }
    } catch {
      setStatus('error');
      setMessage('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={className}>
      {children}
      <button disabled={busy} className={compact ? 'small-button' : 'button primary'}>
        {busy ? 'Saving…' : submitLabel}
      </button>
      {message && <p className={`alert ${status}`}>{message}</p>}
      {credentials && (
        <pre className="credentials">
          Email: {credentials.email}
          {credentials.application_id ? `\nApplication ID: ${credentials.application_id}` : ''}
          {`\nTemporary password: ${credentials.password}`}
        </pre>
      )}
    </form>
  );
}
