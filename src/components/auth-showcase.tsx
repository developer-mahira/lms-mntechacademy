import { Brand } from '@/components/brand';

type ShowcaseProps = {
  eyebrow: string;
  lead: string;
  accent: string;
  tail: string;
  description: string;
};

const HIGHLIGHTS = [
  {
    code: '01',
    title: 'Live Guided Classes',
    detail: 'Join scheduled batch sessions directly from your portal.',
  },
  {
    code: '02',
    title: 'Verified Enrollment & Fees',
    detail: 'Track monthly fee approvals and class access in real time.',
  },
  {
    code: '03',
    title: 'Attendance & Progress',
    detail: 'Monitor your session attendance and academic records cleanly.',
  },
];

export function AuthShowcase({
  eyebrow,
  lead,
  accent,
  tail,
  description,
}: ShowcaseProps) {
  return (
    <section className="auth-aside">
      <div className="auth-aside-top">
        <Brand surface="dark" />
        <a
          className="aside-site-link"
          href="https://mn-tech-academy.vercel.app"
          target="_blank"
          rel="noreferrer"
        >
          Official Website ↗
        </a>
      </div>

      <div className="auth-message">
        <div className="hero-pill">
          <span className="hero-dot" aria-hidden="true" />
          <span>{eyebrow}</span>
        </div>
        <h1>
          {lead} <em>{accent}</em> {tail}
        </h1>
        <p>{description}</p>

        <div className="aside-card" aria-label="Portal highlights">
          {HIGHLIGHTS.map((item) => (
            <div className="aside-card-row" key={item.code}>
              <span className="aside-code">{item.code}</span>
              <div>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="auth-aside-foot">
        <small>© {new Date().getFullYear()} MN Tech Academy · Student &amp; Staff Portal</small>
      </div>
    </section>
  );
}
