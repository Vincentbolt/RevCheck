import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// jsdom lacks matchMedia (used by the landing page and scroll hooks).
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
  }),
});

// IntersectionObserver is not implemented in jsdom.
class IntersectionObserverMock {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
  takeRecords() { return []; }
}
Object.defineProperty(window, 'IntersectionObserver', { writable: true, value: IntersectionObserverMock });

// Recharts needs ResizeObserver for ResponsiveContainer.
class ResizeObserverMock {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}
Object.defineProperty(window, 'ResizeObserver', { writable: true, value: ResizeObserverMock });

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });
