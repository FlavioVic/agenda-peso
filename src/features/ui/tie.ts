import type { ReactNode } from "react";

const HARD_SPACE = "\u00a0";
/** "12 de janeiro", "11 91234-5678" e "às 17h30": partidos em duas linhas, param de ser lidos de uma vez. */
const UNITS = /\d+º? de \p{L}+|\d{2} \d{4,5}-\d{4}|às? \d{1,2}h\d*/gu;

/** Segura na mesma linha o que se lê junto. O que não é texto passa como veio. */
export const tie = (words: ReactNode) =>
  typeof words === "string" ? words.replace(UNITS, (unit) => unit.replaceAll(" ", HARD_SPACE)) : words;
