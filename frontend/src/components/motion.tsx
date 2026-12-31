import { ReactNode } from 'react';
import { useInView } from '../hooks/useScrollFx';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Fades + slides children in when they enter the viewport. */
export function Reveal({ children, delay = 0, y = 28, once = true, className = '' }: {
  children: ReactNode; delay?: number; y?: number; once?: boolean; className?: string;
}) {
  const { ref, inView } = useInView<HTMLDivElement>(once);
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: inView ? 1 : 0,
        transform: inView ? 'translate3d(0,0,0)' : `translate3d(0, ${y}px, 0)`,
        transition: `opacity 700ms ${EASE} ${delay}ms, transform 700ms ${EASE} ${delay}ms`,
        willChange: 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}

/** Word-by-word mask reveal for headlines (scroll-triggered). */
export function AnimatedWords({ text, className = '', wordClassName = '', delay = 0, stagger = 55, once = true }: {
  text: string; className?: string; wordClassName?: string; delay?: number; stagger?: number; once?: boolean;
}) {
  const { ref, inView } = useInView<HTMLSpanElement>(once);
  return (
    <span ref={ref} className={className}>
      {text.split(' ').map((word, i) => (
        <span key={`${word}-${i}`} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <span
            className={`inline-block ${wordClassName}`}
            style={{
              transform: inView ? 'translate3d(0,0,0)' : 'translate3d(0,110%,0)',
              opacity: inView ? 1 : 0,
              transition: `transform 650ms ${EASE} ${delay + i * stagger}ms, opacity 650ms ${delay + i * stagger}ms`,
              willChange: 'transform, opacity',
            }}
          >
            {word}
            {i < text.split(' ').length - 1 ? '\u00A0' : ''}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Scales + fades children in (for product visuals / mocks). */
export function RevealScale({ children, delay = 0, once = true, className = '', id }: {
  children: ReactNode; delay?: number; once?: boolean; className?: string; id?: string;
}) {
  const { ref, inView } = useInView<HTMLDivElement>(once, 0.12);
  return (
    <div
      ref={ref}
      id={id}
      className={className}
      style={{
        opacity: inView ? 1 : 0,
        transform: inView ? 'scale(1)' : 'scale(0.965) translate3d(0, 24px, 0)',
        transition: `opacity 800ms ${EASE} ${delay}ms, transform 800ms ${EASE} ${delay}ms`,
        willChange: 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}
