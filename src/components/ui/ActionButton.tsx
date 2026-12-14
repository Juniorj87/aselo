import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';

type Variant = 'primary' | 'outline' | 'light';
type Size = 'sm' | 'md' | 'lg';

interface ActionButtonProps {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  showArrow?: boolean;
}

const sizeStyles: Record<Size, string> = {
  sm: 'px-4 py-2 text-[13px] gap-1.5',
  md: 'px-5 py-2.5 text-[14px] gap-2',
  lg: 'px-6 py-3.5 text-[15px] gap-2.5',
};

const variantStyles: Record<Variant, string> = {
  primary:
    'bg-berry text-[#f2f4f8] font-semibold hover:bg-berry-deep hover:shadow-[0_0_24px_rgba(59,130,246,0.28)] active:translate-y-px',
  outline:
    'border border-ink/25 text-ink font-semibold hover:border-ink/60 hover:bg-ink/[0.05] active:translate-y-px',
  light:
    'border border-line-light text-[#f2f4f8] font-semibold hover:border-[#f2f4f8]/60 hover:bg-white/[0.06] active:translate-y-px',
};

export function ActionButton({
  children,
  onClick,
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  showArrow = true,
}: ActionButtonProps) {
  const classes = [
    'group inline-flex items-center justify-center rounded-full transition-[color,background-color,border-color,transform] duration-200 ease-out',
    'active:scale-[0.995] focus-visible:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-berry',
    sizeStyles[size],
    variantStyles[variant],
    className,
  ].join(' ');

  const content = (
    <>
      <span>{children}</span>
      {showArrow && (
        <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      )}
    </>
  );

  if (href) {
    return (
      <a href={href} className={classes}>
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={`${classes} cursor-pointer`}>
      {content}
    </button>
  );
}
