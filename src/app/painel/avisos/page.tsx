import type { Metadata } from "next";
import { NoticesScreen } from "@/features/staff/notices";
import { staffPage } from "@/app/_server/pages";
import { notices } from "@/content/notices";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: notices.title };

export default async function NoticesPage() {
  return staffPage(
    paths.notices,
    async (staff) => {
      const [notices, sending] = await Promise.all([staff.notices(), staff.sending()]);
      return { notices, sending };
    },
    (initial) => <NoticesScreen initial={initial} />,
  );
}
