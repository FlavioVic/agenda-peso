import { offeredServices } from "@/server/offers";
import { BookingWizard } from "./booking-wizard";

export const dynamic = "force-dynamic";

export default async function BookingPage() {
  const { rules, services } = await offeredServices("patient");
  return <BookingWizard services={services} changeNoticeMinutes={rules.changeNoticeMinutes} />;
}
