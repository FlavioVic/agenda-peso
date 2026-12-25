import type { Metadata } from "next";
import { PatientsScreen } from "@/features/staff/patients";
import { staffPage } from "@/app/_server/pages";
import { patients } from "@/content/patients";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: patients.title };

/** A busca não entra no endereço: nome de paciente ficaria no histórico do navegador. */
export default async function PatientsPage() {
  return staffPage(
    paths.patients,
    (staff) => staff.patients(""),
    (initial) => <PatientsScreen initial={initial} />,
  );
}
