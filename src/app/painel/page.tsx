import type { Metadata } from "next";
import { staffPage } from "@/app/_server/pages";
import { staffShell } from "@/content/today";
import { paths } from "@/features/shell/paths";
import { TodayScreen } from "@/features/staff/today";

export const metadata: Metadata = { title: staffShell.today };

export default async function TodayPage() {
  return staffPage(
    paths.today,
    (staff) => staff.today(),
    (initial) => <TodayScreen initial={initial} />,
  );
}
