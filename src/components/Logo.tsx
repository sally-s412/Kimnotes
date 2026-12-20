/** App mark: Kim's face (same art as the favicon). `mono` keeps the single-color K used on covers. */
/** Folded-K mark. `mono` renders a single color (used on covers). */
export function LogoMark({ size = 32, mono }: { size?: number; mono?: string }) {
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
  // Kim's winking face, the same artwork as the favicon and app icon.
  return (
    <img
      src={`${import.meta.env.BASE_URL}favicon.svg`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="logo-mark"
    />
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
