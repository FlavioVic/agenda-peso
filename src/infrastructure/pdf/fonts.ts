import { Font } from "@react-pdf/renderer";
import { ASAP } from "./fonts.generated";

const FAMILY = "Asap";
const LONGEST_WORD = 24;

/** A quebra padrão segue o inglês. Aqui a palavra vai inteira para a linha de baixo, e só a que não cabe se parte. */
const splitOnlyHuge = (word: string) =>
  word.length <= LONGEST_WORD ? [word] : (word.match(/.{1,6}/gu) ?? []).map((string) => ({ string, hyphen: null }));

let isReady = false;

export function brandFont(): string {
  if (isReady) return FAMILY;
  Font.register({
    family: FAMILY,
    fonts: Object.entries(ASAP).map(([weight, base64]) => ({
      src: `data:font/woff;base64,${base64}`,
      fontWeight: Number(weight),
    })),
  });
  Font.registerHyphenationCallback(splitOnlyHuge);
  isReady = true;
  return FAMILY;
}
