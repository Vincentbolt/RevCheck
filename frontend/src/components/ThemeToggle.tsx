import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';

/**
 * Sun / Moon theme switch. Shows the theme it will switch to
 * (Sun while dark, Moon while light); styling is supplied by the
 * parent so it matches wherever it is mounted (topbar, auth shell).
 */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, toggle] = useTheme();
  const light = theme === 'light';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      title={light ? 'Switch to dark theme' : 'Switch to light theme'}
      className={className}
    >
      {light ? <Moon className="h-[16px] w-[16px]" /> : <Sun className="h-[16px] w-[16px]" />}
    </button>
  );
}
