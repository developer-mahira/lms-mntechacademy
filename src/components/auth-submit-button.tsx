'use client';

import { useFormStatus } from 'react-dom';

export function AuthSubmitButton({ children, pendingLabel = 'Please wait…' }: { children: React.ReactNode; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return <button className="button primary" type="submit" disabled={pending} aria-live="polite">
    {pending ? pendingLabel : children}
  </button>;
}
