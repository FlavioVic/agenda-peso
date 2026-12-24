/**
 * As três entradas de senha nova recusam as mesmas: Ajustes, `hash-password` e `reset-password` (S21).
 * O motivo vai no nome do teste, para nenhuma senha aparecer na saída.
 */
export const REFUSED_PASSWORDS: readonly (readonly [why: string, password: string])[] = [
  ["com 14 letras", "quatorze letra"],
  ["com mais de 128 letras", "manga ".repeat(22)],
  ["com o nome do produto", "Agenda Peso 2027!!"],
  ["com nutri, em maiúscula e com acento", "NÚTRI da cidade alta"],
  ["com a mesma letra quatro vezes", "manga manga aaaa manga"],
  ["com a mesma letra acentuada quatro vezes", "çççç maçã no café da manhã"],
];
