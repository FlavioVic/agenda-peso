/**
 * Desenho do símbolo, em uma grade de 64: um peso de ferro que é também a folha da agenda.
 * A argola e o corpo dizem peso; o corte da faixa e as casas dizem agenda. O corte tem a mesma largura entre as casas.
 * O dia marcado é redondo como o peso de latão que fica na mesa. Por isso se acha também em uma cor só.
 *
 * Os arquivos soltos de `public/brand` saem daqui. No nome deles, `dark` é a tinta: escura, para fundo claro.
 * Fora da aba do navegador, o símbolo sem o nome ao lado tem 24 px ou mais.
 */
export const GRID = 64;

/** Furos e contorno usam `evenodd`: `body` e `days` são pintados juntos, com a mesma tinta. */
export interface SymbolDrawing {
  /** Argola com ombros, em cima do corte, e a folha, embaixo. */
  body: string;
  /** As casas livres, vazadas. */
  days: string;
  /** O dia marcado. */
  chosen: string;
  /** O que o desenho ocupa. `shoulder` é a altura do ombro, que na assinatura bate com a da maiúscula. */
  box: {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly shoulder: number;
    readonly base: number;
  };
}

export const SYMBOL: SymbolDrawing = {
  body: "M46.7 22L50.3 22A5 5 0 0 1 55.2 26.02L56.2 31L7.8 31L8.8 26.02A5 5 0 0 1 13.7 22L17.3 22A3 3 0 0 0 20.24 18.4A12 12 0 1 1 43.76 18.4A3 3 0 0 0 46.7 22ZM25.8 16A6.2 6.2 0 1 1 38.2 16A6.2 6.2 0 1 1 25.8 16ZM7.12 34.4L56.88 34.4L60.68 53.42A5.5 5.5 0 0 1 55.29 60L8.71 60A5.5 5.5 0 0 1 3.32 53.42Z",
  days: "M16.6 38.7A1.2 1.2 0 0 1 17.8 37.5L23.4 37.5A1.2 1.2 0 0 1 24.6 38.7L24.6 44.3A1.2 1.2 0 0 1 23.4 45.5L17.8 45.5A1.2 1.2 0 0 1 16.6 44.3ZM28 38.7A1.2 1.2 0 0 1 29.2 37.5L34.8 37.5A1.2 1.2 0 0 1 36 38.7L36 44.3A1.2 1.2 0 0 1 34.8 45.5L29.2 45.5A1.2 1.2 0 0 1 28 44.3ZM39.4 38.7A1.2 1.2 0 0 1 40.6 37.5L46.2 37.5A1.2 1.2 0 0 1 47.4 38.7L47.4 44.3A1.2 1.2 0 0 1 46.2 45.5L40.6 45.5A1.2 1.2 0 0 1 39.4 44.3ZM16.6 50.1A1.2 1.2 0 0 1 17.8 48.9L23.4 48.9A1.2 1.2 0 0 1 24.6 50.1L24.6 55.7A1.2 1.2 0 0 1 23.4 56.9L17.8 56.9A1.2 1.2 0 0 1 16.6 55.7ZM28 50.1A1.2 1.2 0 0 1 29.2 48.9L34.8 48.9A1.2 1.2 0 0 1 36 50.1L36 55.7A1.2 1.2 0 0 1 34.8 56.9L29.2 56.9A1.2 1.2 0 0 1 28 55.7Z",
  chosen: "M39 52.8A4.5 4.5 0 1 1 48 52.8A4.5 4.5 0 1 1 39 52.8Z",
  box: { left: 3.2, right: 60.8, top: 4, shoulder: 22, base: 60 },
};

/** Para menos de 24 px: de borda a borda e com tudo em múltiplos de 4, que em 16 px caem no pixel inteiro. */
export const SYMBOL_SMALL: SymbolDrawing = {
  body: "M45.42 20L51.83 20A5 5 0 0 1 56.75 24.11L57.45 28L6.55 28L7.25 24.11A5 5 0 0 1 12.17 20L18.58 20A2.5 2.5 0 0 0 20.9 16.55A12 12 0 1 1 43.1 16.55A2.5 2.5 0 0 0 45.42 20ZM27.4 12A4.6 4.6 0 1 1 36.6 12A4.6 4.6 0 1 1 27.4 12ZM5.82 32L58.18 32L62.93 58.11A5 5 0 0 1 58.01 64L5.99 64A5 5 0 0 1 1.07 58.11Z",
  days: "M16 36.5A0.5 0.5 0 0 1 16.5 36L23.5 36A0.5 0.5 0 0 1 24 36.5L24 43.5A0.5 0.5 0 0 1 23.5 44L16.5 44A0.5 0.5 0 0 1 16 43.5ZM28 36.5A0.5 0.5 0 0 1 28.5 36L35.5 36A0.5 0.5 0 0 1 36 36.5L36 43.5A0.5 0.5 0 0 1 35.5 44L28.5 44A0.5 0.5 0 0 1 28 43.5ZM40 36.5A0.5 0.5 0 0 1 40.5 36L47.5 36A0.5 0.5 0 0 1 48 36.5L48 43.5A0.5 0.5 0 0 1 47.5 44L40.5 44A0.5 0.5 0 0 1 40 43.5ZM16 48.5A0.5 0.5 0 0 1 16.5 48L23.5 48A0.5 0.5 0 0 1 24 48.5L24 55.5A0.5 0.5 0 0 1 23.5 56L16.5 56A0.5 0.5 0 0 1 16 55.5ZM28 48.5A0.5 0.5 0 0 1 28.5 48L35.5 48A0.5 0.5 0 0 1 36 48.5L36 55.5A0.5 0.5 0 0 1 35.5 56L28.5 56A0.5 0.5 0 0 1 28 55.5Z",
  chosen:
    "M40 48.5A0.5 0.5 0 0 1 40.5 48L47.5 48A0.5 0.5 0 0 1 48 48.5L48 55.5A0.5 0.5 0 0 1 47.5 56L40.5 56A0.5 0.5 0 0 1 40 55.5Z",
  box: { left: 1, right: 63, top: 0, shoulder: 20, base: 64 },
};
