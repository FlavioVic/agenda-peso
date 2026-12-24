import { SYMBOL, SYMBOL_SMALL } from "./geometry";
import { SymbolShapes } from "./symbol";
import { WORDMARK } from "./wordmark.generated";

const GAP = 250;
const REM = 16;

interface SignatureProps {
  /** Altura da maiúscula em pixels. Cresce junto com a letra do navegador. */
  capHeight?: number;
  /** `name` é só o nome; `full` põe o símbolo antes. */
  show?: "full" | "name";
  plain?: boolean;
  className?: string;
}

/** O peso assenta na linha de base, o ombro dele bate na altura da maiúscula e só a argola passa. */
function place(capHeight: number) {
  // Abaixo de 16 px de maiúscula o símbolo tem menos de 24, e as casas do desenho grande borram.
  const drawing = capHeight < 16 ? SYMBOL_SMALL : SYMBOL;
  const { left, right, top, shoulder, base } = drawing.box;
  const scale = WORDMARK.capHeight / (base - shoulder);
  const offset = (right - left) * scale + GAP;
  const [x, y] = [-offset - left * scale, -base * scale].map((value) => value.toFixed(2));
  return {
    drawing,
    offset,
    height: (base - top) * scale,
    transform: `translate(${x} ${y}) scale(${scale.toFixed(4)})`,
  };
}

export function Signature({ capHeight = 14, show = "full", plain = false, className }: SignatureProps) {
  const symbol = show === "full" ? place(capHeight) : null;
  const left = symbol?.offset ?? 0;
  const top = symbol?.height ?? WORDMARK.ascent;
  const width = WORDMARK.width + left;
  const height = top + WORDMARK.descent;
  return (
    <svg
      className={className}
      role="img"
      aria-label="Agenda Peso"
      preserveAspectRatio="xMinYMid meet"
      viewBox={[-left, -top, width, height].map((value) => Number(value.toFixed(2))).join(" ")}
      style={{ height: `${((capHeight * height) / WORDMARK.capHeight / REM).toFixed(4)}rem`, width: "auto" }}
    >
      {symbol && (
        <g transform={symbol.transform}>
          <SymbolShapes drawing={symbol.drawing} plain={plain} />
        </g>
      )}
      <path d={WORDMARK.agenda + WORDMARK.peso} fill="currentColor" />
    </svg>
  );
}
