/** O que a fonte embutida sabe desenhar. O teste compara com o arquivo dela. */
const DRAWABLE = /[\n\x20-\x7E\xA0-\xAC\xAE-\xFF–—‘’“”„•…€™−↑↓]/u;

/** Letras e sinais sem decomposição no Unicode, mas com escrita equivalente. */
const EQUIVALENT: Record<string, string> = {
  μ: "µ",
  "≤": "<=",
  "≥": ">=",
  "≈": "~",
  "→": "->",
  "⁄": "/",
  "′": "'",
  "″": '"',
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "―": "—",
  "◦": "•",
  "●": "•",
  "▪": "•",
  ł: "l",
  Ł: "L",
  đ: "d",
  Đ: "D",
  ı: "i",
  œ: "oe",
  Œ: "OE",
};

/** Emoji inteiro: a figura, o tom de pele, a bandeira e o que os cola. */
const PICTURE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\p{Cf}\u{FE00}-\u{FE0F}\u{20E3}]/gu;
/** Marcas registradas contam como figura no Unicode, e a fonte tem as três. */
const TRADEMARK = /[©®™]/u;

/** O número e a unidade não se separam na quebra da linha: "40" no fim de uma e "mg" na outra vira erro de leitura. */
const DOSE = /(?<=\d) (?=(?:mg|mcg|µg|g|kg|ml|l|ui|u|cm|m|h|gotas|comprimidos?|unidades?)\b)/gi;

const known = (sign: string) => (DRAWABLE.test(sign) ? sign : EQUIVALENT[sign]);

function drawable(sign: string): string {
  const same = known(sign);
  if (same !== undefined) return same;
  const plain = [...sign.normalize("NFKD").replace(/\p{M}/gu, "")].map((part) => known(part) ?? "?").join("");
  return plain || "?";
}

/**
 * O texto do paciente, só com o que a fonte desenha: letra sem desenho sairia como um quadrado ou sumiria.
 * O emoji sai, e uma resposta feita só dele vira "?", para ninguém ler silêncio onde houve resposta.
 */
export function printable(text: string): string {
  const written = text.normalize("NFC").replace(PICTURE, (sign) => (TRADEMARK.test(sign) ? sign : ""));
  const drawn = [...written]
    .map(drawable)
    .join("")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .replace(DOSE, "\u00A0")
    .trim();
  return drawn || (text.trim() ? "?" : "");
}
