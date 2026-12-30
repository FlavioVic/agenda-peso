import { useLayoutEffect, useRef, type ChangeEvent } from "react";
import { useEarly } from "./use-early";

const digitsOf = (text: string) => text.replace(/\D/g, "");

/** Onde o cursor fica depois de reescrever: logo após o mesmo dígito em que estava. */
export function caretAfter(formatted: string, digitsBefore: number): number {
  if (digitsBefore === 0) return 0;
  let seen = 0;
  for (let index = 0; index < formatted.length; index += 1) {
    if (/\d/.test(formatted[index] ?? "")) seen += 1;
    if (seen === digitsBefore) return index + 1;
  }
  return formatted.length;
}

interface Edit {
  typed: string;
  /** Posição do cursor no que foi digitado. */
  caret: number;
  /** Os dígitos de antes da tecla. */
  before: string;
  isErasing: boolean;
}

/** Os dígitos que ficam. Apagar um traço ou um espaço da máscara apaga o dígito antes dele, e não prende o cursor. */
export function readEdit({ typed, caret, before, isErasing }: Edit) {
  const digits = digitsOf(typed);
  const position = digitsOf(typed.slice(0, caret)).length;
  const erasedOnlyMask = isErasing && digits === before && position > 0;
  return erasedOnlyMask
    ? { digits: digits.slice(0, position - 1) + digits.slice(position), position: position - 1 }
    : { digits, position };
}

interface MaskOptions {
  /** Só dígitos. */
  value: string;
  onChange: (digits: string) => void;
  format: (digits: string) => string;
  /** Limpa o que foi colado: tira o código do país, corta o que sobra. `before` é o que havia antes. */
  clean: (digits: string, before: string) => string;
}

/** Máscara que escreve em volta do que a pessoa digita e deixa o cursor onde ela o pôs. */
export function useMask({ value, onChange, format, clean }: MaskOptions) {
  const input = useRef<HTMLInputElement>(null);
  useEarly(input, (early) => {
    const digits = clean(digitsOf(early.value), value);
    if (digits !== value) onChange(digits);
  });
  const position = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (position.current === null || document.activeElement !== input.current) return;
    const caret = caretAfter(format(value), position.current);
    input.current?.setSelectionRange(caret, caret);
    position.current = null;
  });

  return {
    ref: input,
    value: format(value),
    onChange: ({ target, nativeEvent }: ChangeEvent<HTMLInputElement>) => {
      const isErasing = nativeEvent instanceof InputEvent && nativeEvent.inputType === "deleteContentBackward";
      const caret = target.selectionStart ?? target.value.length;
      const edit = readEdit({ typed: target.value, caret, before: value, isErasing });
      const digits = clean(edit.digits, value);
      // Só o que saiu do começo empurra o cursor. O que sobrou no fim foi cortado depois dele.
      position.current = Math.max(0, edit.position - Math.max(0, edit.digits.indexOf(digits)));
      onChange(digits);
    },
  };
}
