import "@/features/ui/base.css";
import type { ComponentType } from "react";
import { StageRoot } from "@/features/stage";
import { BirthSheet, DigitsSheet, GoalsSheet, MessageSheet, PersonSheet } from "./ui-lab/answers";
import { AppointmentSheet } from "./ui-lab/appointment";
import { BookingSheet } from "./ui-lab/booking";
import { PanelSheet } from "./ui-lab/panel";
import { StatesSheet } from "./ui-lab/states";
import { WalkSheet } from "./ui-lab/walk";

/** Cada folha monta só peças de `features/ui`, com os textos do produto. `?folha=estados` abre uma delas. */
const SHEETS: Record<string, ComponentType> = {
  marcar: BookingSheet,
  quem: PersonSheet,
  objetivo: GoalsSheet,
  nascimento: BirthSheet,
  recado: MessageSheet,
  numeros: DigitsSheet,
  consulta: AppointmentSheet,
  painel: PanelSheet,
  percurso: WalkSheet,
  estados: StatesSheet,
};

export default function UiLab() {
  const name = new URLSearchParams(location.search).get("folha") ?? "";
  const Sheet = SHEETS[name];
  if (Sheet) {
    return (
      <StageRoot assets="./" sweeps={false}>
        <Sheet />
      </StageRoot>
    );
  }
  return (
    <ul style={{ padding: 32, display: "grid", gap: 16 }}>
      {Object.keys(SHEETS).map((sheet) => (
        <li key={sheet}>
          <a href={`?folha=${sheet}#/lab/ui`}>{sheet}</a>
        </li>
      ))}
    </ul>
  );
}
