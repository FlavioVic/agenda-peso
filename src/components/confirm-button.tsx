"use client";

import { type ReactNode, useRef } from "react";
import { useSubmit } from "./use-submit";

interface Props {
  label: string;
  title: string;
  confirmLabel: string;
  children: ReactNode;
  action: () => Promise<void>;
}

/** Botão que pede confirmação antes de uma ação que não dá para desfazer. */
export function ConfirmButton({ label, title, confirmLabel, children, action }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pending, failure, submit } = useSubmit();
  return (
    <>
      <button type="button" className="danger" onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} aria-label={title}>
        <div className="stack">
          <h2>{title}</h2>
          <p>{children}</p>
          {failure && (
            <p className="error" role="alert">
              {failure}
            </p>
          )}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={pending}
              onClick={() =>
                submit(async () => {
                  await action();
                  dialog.current?.close();
                })
              }
            >
              {confirmLabel}
            </button>
            <button type="button" onClick={() => dialog.current?.close()}>
              Voltar
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
