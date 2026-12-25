import type { Metadata } from "next";
import { PatientScreen } from "@/features/staff/patients";
import { staffPage } from "@/app/_server/pages";
import { patient } from "@/content/patients";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: patient.title };

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return staffPage(
    paths.patient(id),
    (staff) => staff.patient(id),
    (initial) => <PatientScreen key={id} initial={initial} />,
  );
}
