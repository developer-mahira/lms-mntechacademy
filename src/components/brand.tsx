import Image from 'next/image';
import Link from 'next/link';

export function BrandSymbol({
  className = '',
  framed = false,
}: {
  className?: string;
  framed?: boolean;
}) {
  return (
    <span className={`brand-mark-wrap ${framed ? 'is-framed' : ''} ${className}`.trim()}>
      <Image
        className="brand-symbol"
        src="/academy-symbol.png"
        width={88}
        height={52}
        alt="MN Tech Academy"
        priority
      />
    </span>
  );
}

export function Brand({
  href = '/login',
  surface = 'dark',
}: {
  href?: string;
  surface?: 'dark' | 'light' | 'auto';
}) {
  return (
    <Link className={`brand brand-${surface}`} href={href} aria-label="MN Tech Academy home">
      <BrandSymbol framed={surface !== 'dark'} />
      <span className="brand-title">MN Tech Academy</span>
    </Link>
  );
}
