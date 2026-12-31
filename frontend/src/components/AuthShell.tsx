import { useEffect, useRef } from 'react';
import { Link, useMatch } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

import '../styles/login.css';
// Column heights of the stepped grid in the corners (same motif as the reference design).
const COLUMNS = [15, 12, 9, 8, 8, 5, 4, 4, 2, 3, 3, 4, 3, 1, 2];

function CornerGrid({ className }: { className: string }) {
  return (
    <div aria-hidden="true" className={'auth-grid ' + className}>
      {COLUMNS.map((height,x) => <div key={x}>
        {Array.from({length:height}, (_,y) =>
          <i key={y} className={y === height-1 && x%3 !== 0 ? 'loose' : ''}
             style={{animationDelay: -(x+y)*0.61+'s'}} />
        )}
      </div>)}
    </div>
  );
}

/** RevCheck mark: white square with a violet inset — the product's own interpretation of the reference logo. */
export function AppLogo({ size = 26 }: { size?: number }) {
  return <span aria-hidden="true" className="block shrink-0 bg-white" style={{ width: size - 4, height: size - 4, boxShadow: `inset -${size / 3}px -${size / 3}px 0 #8a05ff` }} />;
}

export default function AuthShell({ title, children, subtitle }: { title: string; children: React.ReactNode; subtitle?: string }) {
  const login = !!useMatch('/login');
  const shell = useRef<HTMLDivElement>(null);

  // Move only the stepped edges. Pointer tracking never updates form state.
  useEffect(() => {
    const root = shell.current;
    if (!login || !root) return;
    const motion = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
    const grids = root.querySelectorAll<HTMLElement>('.auth-grid');
    function move(event: PointerEvent) {
      if (!motion.matches || event.pointerType === 'touch') return;
      const dx = 2 * event.clientX / window.innerWidth - 1;
      const dy = 2 * event.clientY / window.innerHeight - 1;
      grids.forEach((grid, i) => {
        const direction = i === 0 ? 1 : -1;
        grid.style.setProperty('--shift-x', direction * dx * 12 + 'px');
        grid.style.setProperty('--shift-y', direction * dy * 12 + 'px');
      });
    }
    root.addEventListener('pointermove', move);
    return () => root.removeEventListener('pointermove', move);
  }, [login]);

  return (
    <div ref={shell} data-login={login || undefined} className="rc-auth relative flex min-h-full items-center justify-center overflow-hidden bg-af-canvas px-4 py-12">
      {!login && <ThemeToggle className="absolute right-4 top-4 z-10 flex items-center justify-center p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100" />}
      <CornerGrid className="left-0 top-0" />
      <CornerGrid className="bottom-0 right-0 rotate-180" />
      <div className="page-in auth-content relative w-full max-w-[364px]">
        <Link to="/" aria-label="RevCheck home" className="mx-auto block h-8 w-8 bg-white shadow-[inset_-12px_-12px_0_#8a05ff]" />
        <h1 className="mb-2 mt-5 text-center text-[30px] font-medium leading-tight tracking-[-0.02em] text-af-ink">{title}</h1>
        {subtitle && <p className="mb-8 mt-0 text-center text-[13px] leading-relaxed text-slate-400">{subtitle}</p>}
        {!subtitle && <div className="mb-8" />}
        {children}
      </div>
    </div>
  );
}
