import { GRID, SYMBOL, SYMBOL_SMALL, type SymbolDrawing } from "./geometry";

interface SymbolShapesProps {
  drawing?: SymbolDrawing;
  plain?: boolean;
}

/** Só as formas, na grade de 64, para quem já tem um `svg` em volta. */
export function SymbolShapes({ drawing = SYMBOL, plain = false }: SymbolShapesProps) {
  const { body, days, chosen } = drawing;
  return (
    <>
      <path d={body + days + (plain ? chosen : "")} fill="currentColor" fillRule="evenodd" />
      {!plain && <path d={chosen} fill="var(--symbol-day)" />}
    </>
  );
}

interface BrandSymbolProps {
  size?: number | string;
  /** Desenho para menos de 24 px. */
  small?: boolean;
  /** Uma cor só, a do texto em volta. Para carimbo, impressão sem cor e fundo colorido. */
  plain?: boolean;
  /** Só quando o símbolo aparece sem o nome ao lado. */
  label?: string;
  className?: string;
}

export function BrandSymbol({ size = "1em", small = false, plain = false, label, className }: BrandSymbolProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox={`0 0 ${GRID} ${GRID}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <SymbolShapes drawing={small ? SYMBOL_SMALL : SYMBOL} plain={plain} />
    </svg>
  );
}
