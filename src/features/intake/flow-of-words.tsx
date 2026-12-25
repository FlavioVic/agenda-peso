"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import styles from "./intake.module.css";

/** Guarda para cada palavra o lugar que ela ocupa escolhida, com a letra mais pesada. */
function holdPlaces(flow: HTMLElement) {
  const labels = [...flow.querySelectorAll("label")];
  for (const label of labels) label.removeAttribute("style");
  flow.dataset.measuring = "chosen";
  const places = labels.map((label) => label.getBoundingClientRect());
  // Volta ao peso de antes ainda sem passagem: só o toque de alguém anima uma palavra.
  flow.dataset.measuring = "";
  void flow.offsetWidth;
  labels.forEach(({ lastElementChild: word }) => word && getComputedStyle(word).fontWeight);
  delete flow.dataset.measuring;
  labels.forEach((label, index) => {
    const { width = 0, height = 0 } = places[index] ?? {};
    label.style.minWidth = `min(100%, ${Math.ceil(width)}px)`;
    label.style.minHeight = `${Math.ceil(height)}px`;
  });
}

/** Respostas que correm como texto. Escolher uma a engrossa, e nem por isso as outras mudam de lugar. */
export function Flow({ children }: { children: ReactNode }) {
  const flow = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { current } = flow;
    if (!current) return;
    let isGone = false;
    const hold = () => !isGone && holdPlaces(current);
    hold();
    void document.fonts.ready.then(hold);
    window.addEventListener("resize", hold);
    // Aparecem mais opções quando a lista se abre.
    const added = new MutationObserver(hold);
    added.observe(current, { childList: true, subtree: true });
    return () => {
      isGone = true;
      added.disconnect();
      window.removeEventListener("resize", hold);
    };
  }, []);
  return (
    <div ref={flow} className={styles.flow}>
      {children}
    </div>
  );
}
