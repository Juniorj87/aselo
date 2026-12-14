import type { ReactNode } from 'react';

interface PanelProps {
  children: ReactNode;
  className?: string;
  tone?: 'paper' | 'dark' | 'flat';
  interactive?: boolean;
}

const tones = {
  paper: 'card',
  dark: 'card-dark',
  flat: 'card-flat',
};

export function Panel({
  children,
  className = '',
  tone = 'paper',
  interactive = false,
}: PanelProps) {
  return (
    <div
      className={[
        'relative overflow-hidden',
        tones[tone],
        interactive
          ? 'transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-clay/45'
          : '',
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
}
