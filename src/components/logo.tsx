export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="4" y="3.5" width="18" height="24" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9 10.5h8M9 15h8M9 19.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M22.5 14.5l5.5 5.5-7.5 7.5H15v-5.5l7.5-7.5z" fill="var(--surface)" stroke="var(--vermilion)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="24.5" cy="18" r="1.1" fill="var(--vermilion)" />
    </svg>
  );
}
