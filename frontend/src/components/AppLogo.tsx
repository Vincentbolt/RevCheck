/** The enclosing link or adjacent wordmark supplies the accessible name. */
export function AppLogo({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/favicon.svg"
      width={size}
      height={size}
      className={`block shrink-0 ${className}`}
      alt=""
    />
  );
}
