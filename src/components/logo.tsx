export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M5 4.5h15.5L27 11v16.5H5z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M20.5 4.5V11H27" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 17.5h9M10 21.5h9M10 24.5h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="24.4" cy="23.6" r="3.1" fill="var(--accent)" />
    </svg>
  );
}
