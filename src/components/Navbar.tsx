import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { motion, useScroll, useSpring } from 'motion/react';
import { AseloLogo } from './AseloLogo';
import { ActionButton } from './ui/ActionButton';

interface NavbarProps {
  onOpenModal: (context: string) => void;
}

const NAV_LINKS = [
  { label: 'Flow', href: '#flow' },
  { label: 'Numbers', href: '#numbers' },
  { label: 'App', href: '#app' },
  { label: 'Risk', href: '#risk' },
];

export function Navbar({ onOpenModal }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const launch = (context: string) => {
    setMobileOpen(false);
    onOpenModal(context);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div
        className={`relative transition-colors duration-300 ${
          scrolled || mobileOpen
            ? 'border-b border-white/[0.08] bg-[#06070a]/85 backdrop-blur-md'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <nav
          aria-label="Primary navigation"
          className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:px-8"
        >
          <a href="#top" aria-label="ASELO home" className="rounded-md">
            <AseloLogo tone="light" />
          </a>

          <div className="hidden items-center gap-9 lg:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#9aa3b2] transition-colors duration-200 hover:text-[#f2f4f8]"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => launch('Documentation')}
              className="cursor-pointer font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#9aa3b2] transition-colors duration-200 hover:text-[#f2f4f8]"
            >
              Docs
            </button>
          </div>

          <div className="flex items-center gap-3">
            <ActionButton
              size="sm"
              onClick={() => launch('Launch App')}
              showArrow={false}
              className="hidden sm:inline-flex"
            >
              Open app
            </ActionButton>

            <button
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex cursor-pointer items-center justify-center rounded-full border border-white/15 p-2.5 text-[#f2f4f8] transition-colors hover:bg-white/[0.06] lg:hidden"
            >
              {mobileOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </nav>

        {/* Scroll-driven hairline progress bar */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX, transformOrigin: '0% 50%' }}
          className="absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-[#3b82f6] via-[#60a5fa] to-[#38bdf8]"
        />

        {mobileOpen && (
          <div className="border-t border-white/10 bg-[#06070a]/95 px-5 pb-6 pt-3 backdrop-blur-md lg:hidden">
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="py-2.5 font-mono text-[12px] uppercase tracking-[0.16em] text-[#9aa3b2] transition-colors hover:text-[#f2f4f8]"
                >
                  {item.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => launch('Documentation')}
                className="cursor-pointer py-2.5 text-left font-mono text-[12px] uppercase tracking-[0.16em] text-[#9aa3b2] transition-colors hover:text-[#f2f4f8]"
              >
                Docs
              </button>
            </div>
            <div className="mt-4 pt-3 border-t border-white/10">
              <ActionButton
                size="md"
                onClick={() => launch('Launch App')}
                className="w-full"
              >
                Open the app
              </ActionButton>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
