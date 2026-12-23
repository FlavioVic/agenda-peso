import type { ReactNode } from "react";

/** Desenhos simplificados da escala de Bristol, do tipo 1 ao 7. */
const FIGURES: ReactNode[] = [
  <g key="1">
    <circle cx="12" cy="20" r="6" />
    <circle cx="28" cy="13" r="6" />
    <circle cx="42" cy="22" r="6" />
    <circle cx="58" cy="14" r="6" />
  </g>,
  <g key="2">
    <circle cx="14" cy="17" r="10" />
    <circle cx="27" cy="15" r="10" />
    <circle cx="41" cy="18" r="11" />
    <circle cx="57" cy="16" r="10" />
  </g>,
  <g key="3">
    <rect x="4" y="8" width="66" height="18" rx="9" />
    <path d="M20 9l4 8M36 25l3-8M52 9l-2 8" stroke="#4d2e16" strokeWidth="2.5" />
  </g>,
  <path key="4" d="M9 22c14-16 22 8 34-4 8-8 14-6 22-6" stroke="#8a5a33" strokeWidth="12" fill="none" strokeLinecap="round" />,
  <g key="5">
    <ellipse cx="14" cy="20" rx="10" ry="8" />
    <ellipse cx="37" cy="14" rx="10" ry="8" />
    <ellipse cx="60" cy="21" rx="10" ry="8" />
  </g>,
  <path key="6" d="M6 24c-4-8 6-8 8-13 5-6 9 2 14-3 6-6 10 3 16 0 8-4 10 5 16 5 9 2 9 13 0 14-16 4-46 4-54-3z" />,
  <path key="7" d="M4 24c10-8 20-2 30-6s24-4 36 5c-8 8-58 9-66 1z" fill="#b58a5c" />,
];

export function BristolFigure({ type }: { type: number }) {
  return (
    <svg viewBox="0 0 74 34" width="74" height="34" fill="#8a5a33" aria-hidden="true">
      {FIGURES[type - 1]}
    </svg>
  );
}
