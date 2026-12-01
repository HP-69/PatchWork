export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="2 2 20 20" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path fill="#2f4a8a" d="M2 2h10v10H2z" />
      <path fill="#d9a441" d="M12 2h10L12 12zM12 12v10H2z" />
      <path fill="#a8402f" d="M22 2v10H12zM2 12h10L2 22z" />
      <path fill="#3f6b45" d="M12 12h10v10H12z" />
    </svg>
  );
}
