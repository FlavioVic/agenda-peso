import Link from "next/link";
import { PatientShell } from "@/components/patient-shell";

export default function NotFound() {
  return (
    <PatientShell title="Página não encontrada" lead="O endereço mudou ou nunca existiu." fruit="cacau">
      <div>
        <Link className="button primary" href="/">
          Ir para o início
        </Link>
      </div>
    </PatientShell>
  );
}
