import { useId } from 'react';

/** Folded-K mark. `mono` renders a single color (used on covers). */
export function LogoMark({ size = 32, mono }: { size?: number; mono?: string }) {
  const id = useId().replace(/:/g, '');
  if (mono)
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <g fill={mono}>
          <path d="M11 7.5h12.5v49H11z" />
          <path d="M23.5 31 43 7.5h14L31.5 38.5z" opacity=".8" />
          <path d="M29 37.5 57 56.5H42.5L23.5 43z" />
        </g>
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--logo-a, #2A78FF)" />
          <stop offset="1" stopColor="var(--logo-b, #0B46CF)" />
        </linearGradient>
        <linearGradient id={`a${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--logo-c, #5FA2FF)" />
          <stop offset="1" stopColor="var(--logo-d, #2F7BFF)" />
        </linearGradient>
      </defs>
      <path d="M11 7.5h12.5v49H11z" fill={`url(#s${id})`} />
      <path d="M23.5 31 43 7.5h14L31.5 38.5z" fill={`url(#a${id})`} />
      <path d="M23.5 31l8 7.5-8 3z" fill="var(--logo-fold, #0A3BAE)" />
      <path d="M29 37.5 57 56.5H42.5L23.5 43z" fill="var(--logo-e, #1557E8)" />
    </svg>
  );
}

export function Wordmark({ size = 30 }: { size?: number }) {
  return (
    <span className="wordmark" aria-label="KimNotes">
      <LogoMark size={size} />
      <span className="wordmark-text">KimNotes</span>
    </span>
  );
}
