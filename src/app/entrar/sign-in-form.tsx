"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

export function SignInForm({ appointmentId }: { appointmentId?: string }) {
  const [error, submit, pending] = useActionState(signIn, "");
  return (
    <form action={submit} className="stack">
      {appointmentId && <input type="hidden" name="consulta" value={appointmentId} />}
      <label>
        Senha
        <input name="password" type="password" required autoComplete="current-password" />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div>
        <button className="primary" disabled={pending}>
          Entrar
        </button>
      </div>
    </form>
  );
}
