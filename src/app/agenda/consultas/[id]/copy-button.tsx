"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [status, setStatus] = useState("");
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setStatus("Resumo copiado."),
      () => setStatus("O navegador não deixou copiar."),
    );
  return (
    <div className="row">
      <button type="button" onClick={copy}>
        Copiar resumo em texto
      </button>
      <span role="status">{status}</span>
    </div>
  );
}
