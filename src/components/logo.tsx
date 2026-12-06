export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="var(--obsidian-card)" stroke="rgba(255,255,255,0.12)" />
      <path d="M9.5 8.5h11.5L26 13.5V27.5H9.5z" stroke="#34D399" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M21 8.5v5h5" stroke="#34D399" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M13 17.5h8.5M13 21.5h6" stroke="#F8FAFC" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="24" cy="24" r="3" fill="#F59E0B" />
    </svg>
  );
}
