import { useEffect } from 'react';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Cinematic intro: after mount, the page glides automatically from the top
 * down to the product visual. Any user interaction (wheel, touch, key,
 * mouse-down) cancels it immediately and hands control back.
 */
export function useAutoScrollIntro(enabled = true) {
  useEffect(() => {
    if (!enabled || reduced()) return;
    if (window.innerWidth < 1024) return; // desktop-only flourish

    const targetEl = document.getElementById('product-visual');
    if (!targetEl) return;

    const start = window.scrollY;
    if (start > 200) return; // deep-linked / restored position — don't hijack

    const max = document.documentElement.scrollHeight - window.innerHeight;
    const target = Math.min(targetEl.getBoundingClientRect().top + window.scrollY - 96, max);
    if (target <= start + 40) return;

    const duration = 4200;
    const t0 = performance.now();
    let raf = 0;
    let canceled = false;

    const cleanup = () => {
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((e) =>
        window.removeEventListener(e, cancel),
      );
    };
    const cancel = () => {
      canceled = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((e) =>
      window.addEventListener(e, cancel, { passive: true }),
    );

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const tick = (now: number) => {
      if (canceled) return;
      const t = Math.min(1, (now - t0) / duration);
      window.scrollTo(0, start + (target - start) * easeInOutCubic(t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else cleanup();
    };

    const kickoff = window.setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, 1000); // let the hero word-reveal play first

    return () => {
      window.clearTimeout(kickoff);
      canceled = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [enabled]);
}
