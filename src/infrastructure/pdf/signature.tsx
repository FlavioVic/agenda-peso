import { G, Path, Svg } from "@react-pdf/renderer";
import { SYMBOL } from "@/design/geometry";
import { PAPER } from "@/design/tokens";
import { WORDMARK } from "@/design/wordmark.generated";

const GAP = 250;

/** A assinatura de `src/design`, com as formas do PDF, que não conhece o SVG da página. */
export function Signature({ capHeight }: { capHeight: number }) {
  const { body, days, chosen, box } = SYMBOL;
  const scale = WORDMARK.capHeight / (box.base - box.shoulder);
  const left = (box.right - box.left) * scale + GAP;
  const top = (box.base - box.top) * scale;
  const [width, height] = [left + WORDMARK.width, top + WORDMARK.descent];
  const point = capHeight / WORDMARK.capHeight;
  return (
    <Svg viewBox={`0 0 ${width} ${height}`} style={{ width: width * point, height: height * point }}>
      <G transform={`translate(${-box.left * scale} ${top - box.base * scale}) scale(${scale})`}>
        <Path d={body + days} fill={PAPER.ink} fillRule="evenodd" />
        <Path d={chosen} fill={PAPER.symbolDay} />
      </G>
      <G transform={`translate(${left} ${top})`}>
        <Path d={WORDMARK.agenda + WORDMARK.peso} fill={PAPER.ink} />
      </G>
    </Svg>
  );
}
