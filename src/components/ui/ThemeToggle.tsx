import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';

export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem('veyra-theme') ?? window.localStorage.getItem('lendos-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'dark';
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  window.localStorage.setItem('veyra-theme', theme);
}

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
  variant?: 'surface' | 'chrome';
  className?: string;
}

export function ThemeToggle({
  theme,
  onToggle,
  variant = 'surface',
  className = '',
}: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const base =
    variant === 'chrome'
      ? 'border-white/15 bg-white/[0.06] text-[#edf3ee]/85 hover:bg-white/[0.12] hover:text-[#edf3ee]'
      : 'border-line bg-chalk/70 text-ink/80 hover:bg-ink/[0.06] hover:text-ink';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Light theme' : 'Dark theme'}
      className={`inline-flex cursor-pointer items-center justify-center rounded-full border p-2 transition-colors ${base} ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
