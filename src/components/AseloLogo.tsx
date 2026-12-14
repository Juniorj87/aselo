interface AseloLogoProps {
  className?: string;
  showWordmark?: boolean;
  tone?: 'dark' | 'light';
}

export function AseloLogo({
  className = '',
  showWordmark = true,
  tone = 'dark',
}: AseloLogoProps) {
  const onDark = tone === 'dark';

  return (
    <span
      className={`inline-flex select-none items-center gap-2.5 ${
        onDark ? 'text-ink' : 'text-[#edf3ee]'
      } ${className}`}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="15"
          cy="17"
          r="10.5"
          stroke="currentColor"
          strokeWidth="2.6"
        />
        <circle cx="25" cy="8" r="4" fill="var(--color-berry, #3b82f6)" />
      </svg>

      {showWordmark && (
        <span className="font-display text-[16px] font-semibold tracking-[-0.01em]">
          ASELO
        </span>
      )}
    </span>
  );
}
