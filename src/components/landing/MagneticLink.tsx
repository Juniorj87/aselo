'use client';

import { useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface MagneticLinkProps {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  showArrow?: boolean;
  className?: string;
  lineColor?: 'copper' | 'bone';
  type?: 'button' | 'submit';
  ariaLabel?: string;
}

export default function MagneticLink({
  children,
  href,
  onClick,
  showArrow = false,
  className = '',
  lineColor = 'copper',
  type = 'button',
  ariaLabel,
}: MagneticLinkProps) {
  const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.22;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.28;
    setOffset({ x: dx, y: dy });
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setOffset({ x: 0, y: 0 });
  };

  const underlineClass =
    lineColor === 'copper' ? 'bg-[#B87A5A]' : 'bg-[#F5F3EE]';

  const content = (
    <span
      className="relative inline-flex items-center gap-2.5 transition-transform duration-200 ease-out"
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
      }}
    >
      <span className="relative pb-1">
        <span
          className={`transition-colors duration-200 ${
            hovered ? 'text-[#B87A5A]' : 'text-[#F5F3EE]'
          }`}
        >
          {children}
        </span>
        <span
          aria-hidden="true"
          className={`absolute bottom-0 left-0 h-[1px] w-full origin-left transition-transform duration-300 ease-out ${underlineClass} ${
            hovered ? 'scale-x-100' : 'scale-x-[0.28] opacity-60'
          }`}
        />
      </span>

      {showArrow && (
        <ArrowUpRight
          aria-hidden="true"
          className={`h-4 w-4 transition-transform duration-300 ease-out ${
            hovered
              ? 'translate-x-0.5 -translate-y-0.5 text-[#B87A5A]'
              : 'text-[#B87A5A]/80'
          }`}
        />
      )}
    </span>
  );

  const sharedProps = {
    ref,
    onMouseEnter: () => setHovered(true),
    onMouseMove: handleMouseMove,
    onMouseLeave: handleMouseLeave,
    'aria-label': ariaLabel,
    className: `inline-flex items-center bg-transparent p-0 border-0 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A] ${className}`,
  };

  if (href) {
    return (
      <a href={href} onClick={onClick} {...sharedProps}>
        {content}
      </a>
    );
  }

  return (
    <button type={type} onClick={onClick} {...sharedProps}>
      {content}
    </button>
  );
}
