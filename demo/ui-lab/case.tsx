import type { ReactNode } from "react";
import { Section } from "@/features/ui";

export const HUGE = "Colesterol ou triglicérides altos descobertos no exame admissional do ano retrasado";
export const nothing = () => {};

export const Case = ({ name, children }: { name: string; children: ReactNode }) => (
  <div style={{ minWidth: 0 }}>
    <p style={{ color: "var(--ink-quiet)", fontSize: 13, marginBottom: 8 }}>{name}</p>
    {children}
  </div>
);

export const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <Section title={title}>
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 19rem), 1fr))",
        gap: "32px 56px",
        alignItems: "start",
      }}
    >
      {children}
    </div>
  </Section>
);
