import type { ReactNode } from "react";
import { StageRoot } from "@/features/stage";

/** A mesa fica montada enquanto se anda entre marcar, responder, ver a consulta e entrar: um canvas do começo ao fim. */
export default function TableLayout({ children }: { children: ReactNode }) {
  return <StageRoot>{children}</StageRoot>;
}
