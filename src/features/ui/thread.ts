import type { PointerEvent } from "react";

/** O fio acende a partir do ponto tocado. Pelo teclado, ele nasce no começo da palavra. */
export function lightFromTouch({ currentTarget, clientX }: PointerEvent<HTMLElement>) {
  const word = currentTarget.querySelector<HTMLElement>("[data-thread]") ?? currentTarget;
  const { left, width } = word.getBoundingClientRect();
  const share = width > 0 ? (clientX - left) / width : 0;
  word.style.setProperty("--from", `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`);
}
