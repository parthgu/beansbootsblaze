/** One paw print. Four toe beans and a pad. */
export function Paw({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="43" rx="15" ry="12.5" />
      <ellipse cx="12.5" cy="28" rx="6.2" ry="8" transform="rotate(-22 12.5 28)" />
      <ellipse cx="25" cy="16.5" rx="6.4" ry="8.6" transform="rotate(-7 25 16.5)" />
      <ellipse cx="39" cy="16.5" rx="6.4" ry="8.6" transform="rotate(7 39 16.5)" />
      <ellipse cx="51.5" cy="28" rx="6.2" ry="8" transform="rotate(22 51.5 28)" />
    </svg>
  );
}
