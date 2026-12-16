interface RouteProfileProps {
  className?: string;
}

/** Perfil de marcha: aproximación, collado y descenso largo. */
export function RouteProfile({ className }: RouteProfileProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 160 36" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M2 28 H34 L52 16 L68 8 L86 12 L158 26"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.75"
      />
    </svg>
  );
}
