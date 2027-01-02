import { useSyncExternalStore } from 'react';

/**
 * Dark (default) / light theme state. The applied theme is the `light` class on
 * <html> (set before first paint by the inline script in index.html, so there is
 * no flash), and the choice is persisted in localStorage under `rc.theme`.
 */

export type Theme = 'dark' | 'light';

const KEY = 'rc.theme';

function readStored(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}

let current: Theme = readStored();
const listeners = new Set<() => void>();

function apply(theme: Theme, persist = true) {
  current = theme;
  document.documentElement.classList.toggle('light', theme === 'light');
  if (persist) try { localStorage.setItem(KEY, theme); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    const stored = readStored();
    if (stored !== current) apply(stored, false);
  });
}

export function getTheme(): Theme { return current; }
export function setTheme(theme: Theme) { if (theme !== current) apply(theme); }
export function toggleTheme() { apply(current === 'dark' ? 'light' : 'dark'); }

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Current theme plus a toggle, reactive across all mounted components. */
export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(subscribe, getTheme);
  return [theme, toggleTheme];
}
