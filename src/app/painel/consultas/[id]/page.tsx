import type { Metadata } from "next";
import { staffPage } from "@/app/_server/pages";
import { visit } from "@/content/visit";
import { paths } from "@/features/shell/paths";
import { VisitScreen } from "@/features/staff/visit";

/** Sem o nome de quem vem: o título da aba aparece para quem passa atrás da mesa. */
export const metadata: Metadata = { title: visit.title };

export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return staffPage(
    paths.visit(id),
    (staff) => staff.visit(id),
    (initial) => <VisitScreen key={id} initial={initial} />,
  );
}
