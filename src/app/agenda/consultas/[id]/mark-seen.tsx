"use client";

import { useEffect } from "react";

/** Tira o selo "Nova" quando a página é de fato aberta, e não quando o Next a pré-carrega. */
export function MarkSeen({ action }: { action: () => Promise<void> }) {
  useEffect(() => {
    void action();
    // Uma vez por abertura da página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
