"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { system } from "@/content/system";
import styles from "./connection.module.css";

/** Quanto a notícia de que a internet voltou fica na tela. */
const GOOD_NEWS = 4000;

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

const useIsOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

/** Uma linha no alto quando a rede cai, e um fio de luz quando a próxima tela demora. Fora disso, nada. */
export function Connection({ isOpening }: { isOpening: boolean }) {
  const isOnline = useIsOnline();
  const [isBack, setBack] = useState(false);
  const [wasOnline, setWasOnline] = useState(isOnline);
  if (wasOnline !== isOnline) {
    setWasOnline(isOnline);
    setBack(isOnline);
  }
  useEffect(() => {
    if (!isBack) return;
    const gone = setTimeout(() => setBack(false), GOOD_NEWS);
    return () => clearTimeout(gone);
  }, [isBack]);

  const words = isOnline ? (isBack ? system.backOnline : null) : system.offline;
  return (
    <>
      <p role="status" className={styles.news}>
        {words}
      </p>
      {isOpening && isOnline && <span className={styles.opening} aria-hidden="true" />}
    </>
  );
}
