"use client";

import { PatientShell } from "@/components/patient-shell";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <PatientShell title="Algo deu errado" lead="O problema é nosso, não seu. Tente de novo em instantes." fruit="cacau">
      <div>
        <button type="button" className="primary" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </PatientShell>
  );
}
