'use client';

import { Brand } from '@/components/brand';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="center-page">
      <section className="auth-card state-card">
        <Brand surface="auto" />
        <span className="eyebrow">Something Went Wrong</span>
        <h2>We couldn’t load this page</h2>
        <p className="muted">
          Please try again. If the problem persists, contact your academy administrator.
        </p>
        <button className="button primary" type="button" onClick={() => reset()}>
          Try again <span aria-hidden="true">→</span>
        </button>
      </section>
    </main>
  );
}
