import type { ReactNode } from "react";

/** Texto que entra subindo de trás de uma máscara. */
export const Unmask = ({ children }: { children: ReactNode }) => (
  <span className="unmask">
    <span>{children}</span>
  </span>
);
