import { type CSSProperties, useId } from "react";

import { DIAL, DIAL_CENTER, GRID, HAND_AT_NOON, handAngle, PLATE, RESTING_MINUTES } from "./geometry";

interface BrandSymbolProps {
  /** Minutos desde a meia-noite. Sem isso, fica na posição de descanso, 13h30. */
  minutes?: number;
  size?: number | string;
  /** Uma cor só, a do texto em volta. Para carimbo, impressão sem cor e fundo colorido. */
  plain?: boolean;
  /** Só quando o símbolo aparece sem o nome ao lado. */
  label?: string;
  className?: string;
}

const pivot: CSSProperties = {
  transformBox: "view-box",
  transformOrigin: `${DIAL_CENTER.x}px ${DIAL_CENTER.y}px`,
  transition: "transform var(--time-hour, 700ms) var(--ease-settle, ease-out)",
};

export function BrandSymbol({
  minutes = RESTING_MINUTES,
  size = "1em",
  plain = false,
  label,
  className,
}: BrandSymbolProps) {
  const mask = useId();
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox={`0 0 ${GRID} ${GRID}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={GRID} height={GRID}>
        <rect width={GRID} height={GRID} fill="#fff" />
        <path d={HAND_AT_NOON} style={{ ...pivot, transform: `rotate(${handAngle(minutes)}deg)` }} />
      </mask>
      <path d={PLATE} fill="currentColor" />
      <path d={DIAL} fill={plain ? "currentColor" : "var(--mark)"} mask={`url(#${mask})`} />
    </svg>
  );
}
