import type { Metadata } from "next";
import { staffPage } from "@/app/_server/pages";
import { agenda } from "@/content/agenda";
import { mondayOf, slotAt } from "@/domain/scheduling/time";
import { paths } from "@/features/shell/paths";
import { WeekScreen } from "@/features/staff/agenda";

export const metadata: Metadata = { title: agenda.title };

export default async function WeekPage() {
  const monday = mondayOf(slotAt(new Date().toISOString()).day);
  return staffPage(
    paths.week,
    (staff) => staff.week(monday),
    (initial) => <WeekScreen initial={initial} />,
  );
}
