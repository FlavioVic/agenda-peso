"use client";

import { useActionState } from "react";
import { openAppointment } from "./actions";

export function AccessForm() {
  const [state, submit, pending] = useActionState(openAppointment, { code: "", phone: "", error: "" });
  return (
    <form action={submit} className="stack">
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
