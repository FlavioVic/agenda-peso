import type { Metadata } from "next";
import { NoticesScreen } from "@/features/staff/notices";
import { staffPage } from "@/app/_server/pages";
import { notices } from "@/content/notices";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: notices.title };

export default async function NoticesPage() {
  return staffPage(
    paths.notices,
    (staff) => staff.notices(),
    (initial) => <NoticesScreen initial={initial} />,
  );
}
