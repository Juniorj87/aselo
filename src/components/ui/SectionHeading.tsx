import type { ReactNode } from 'react';

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  className?: string;
  tone?: 'dark' | 'light';
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  className = '',
  tone = 'light',
}: SectionHeadingProps) {
  const onDark = tone === 'dark';

  return (
    <div className={['max-w-2xl', className].join(' ')}>
      <div className="flex items-center gap-2.5">
        <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
        <span
          className={[
            'stamp',
            onDark ? 'text-bone/55' : 'text-ink/50',
          ].join(' ')}
        >
          {eyebrow}
        </span>
      </div>

      <h2
        className={[
          'mt-5 text-[2.1rem] leading-[1.06] sm:text-[2.7rem] lg:text-[3.1rem]',
          onDark ? 'text-bone' : 'text-ink',
        ].join(' ')}
      >
        {title}
      </h2>

      {description && (
        <p
          className={[
            'mt-5 max-w-xl text-[15.5px] leading-[1.65]',
            onDark ? 'text-bone/60' : 'text-ink/60',
          ].join(' ')}
        >
          {description}
        </p>
      )}
    </div>
  );
}
