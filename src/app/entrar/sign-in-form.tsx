"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

export function SignInForm({ demoPassword }: { demoPassword?: string }) {
  const [error, submit, pending] = useActionState(signIn, "");
  return (
    <form action={submit} className="stack">
      <h2>Entrar na agenda</h2>
      <label>
        Senha
        <input name="password" type="password" required autoComplete="current-password" />
      </label>
      {demoPassword && (
        <p className="muted">
          Nesta demonstração, a senha é <b>{demoPassword}</b>.
        </p>
      )}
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
