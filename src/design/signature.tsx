import { dialPath, PLATE } from "./geometry";
import { WORDMARK } from "./wordmark.generated";

/** O símbolo pisa na linha de base das letras e tem uma vez e meia a altura da maiúscula. */
const SCALE = (WORDMARK.capHeight * 1.5) / 56;
const SYMBOL_WIDTH = 60 * SCALE;
const GAP = 200;
const LEFT = SYMBOL_WIDTH + GAP;
const TOP = 56 * SCALE;

interface SignatureProps {
  /** Altura da maiúscula, em qualquer unidade de CSS. */
  capHeight?: string;
  /** `name` é só o nome; `full` põe o símbolo antes. */
  show?: "full" | "name";
  plain?: boolean;
  className?: string;
}

export function Signature({ capHeight = "0.875rem", show = "full", plain = false, className }: SignatureProps) {
  const full = show === "full";
  const left = full ? -LEFT : 0;
  const top = full ? TOP : WORDMARK.ascent;
  const width = WORDMARK.width - left;
  const height = top + WORDMARK.descent;
  return (
    <svg
      className={className}
      role="img"
      aria-label="Agenda Peso"
      preserveAspectRatio="xMinYMid meet"
      viewBox={`${left} ${-top} ${width} ${height}`}
      style={{ height: `calc(${capHeight} * ${(height / WORDMARK.capHeight).toFixed(4)})`, width: "auto" }}
    >
      {full && (
        <g transform={`translate(${left - 2 * SCALE} ${-60 * SCALE}) scale(${SCALE})`}>
          <path d={PLATE} fill="currentColor" />
          <path d={dialPath()} fill={plain ? "currentColor" : "var(--mark)"} />
        </g>
      )}
      <path d={WORDMARK.agenda + WORDMARK.peso} fill="currentColor" />
    </svg>
  );
}
