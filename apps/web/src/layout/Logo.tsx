import { Link } from 'react-router-dom';
import { cx } from '../ui/cx';

/** Marca de Convoca: un sello pequeno y el nombre. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cx('inline-flex min-h-11 items-center gap-2.5 rounded-control', className)}
      aria-label="Convoca, ir a la cartelera"
    >
      <svg viewBox="0 0 32 32" aria-hidden className="size-8 text-tinta">
        <circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle
          cx="16"
          cy="16"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          opacity=".4"
        />
        <path
          d="M11 16.5l3.4 3.4L21.5 12.5"
          fill="none"
          stroke="var(--color-apoyo)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="font-titulo text-[20px] font-semibold tracking-[-0.01em]">Convoca</span>
        <span className="mt-1 text-[11px] font-medium tracking-wide text-tinta/70 uppercase">
          EIS · UNDAC
        </span>
      </span>
    </Link>
  );
}
