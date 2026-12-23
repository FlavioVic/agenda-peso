"use client";

import { useActionState } from "react";
import { openAppointment } from "./actions";

export function AccessForm({ example }: { example: { code: string; phone: string } | null }) {
  const [state, submit, pending] = useActionState(openAppointment, { code: "", phone: "", ...example, error: "" });
  return (
    <form action={submit} className="stack">
      <h2>Abrir minha consulta</h2>
      <p>Use o código que apareceu na confirmação e o WhatsApp informado ao marcar.</p>
      <div className="pair">
        <label>
          Código
          <input name="code" required maxLength={6} autoComplete="off" autoCapitalize="characters" defaultValue={state.code} />
        </label>
        <label>
          WhatsApp com DDD
          <input name="phone" type="tel" required autoComplete="tel" defaultValue={state.phone} />
        </label>
      </div>
      {example && <p className="muted">Já preenchido com uma consulta fictícia, para você testar.</p>}
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      <div>
        <button className="primary" disabled={pending}>
          Abrir consulta
        </button>
      </div>
    </form>
  );
}
