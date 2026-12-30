import type { Metadata } from "next";
import { bookingPage, findBookingOptions } from "@/app/_server/booking-page";
import { SHARE_IMAGE } from "@/app/share-image";
import { booking } from "@/content/booking";
import { paths } from "@/features/shell/paths";

/** A prévia do link diz de quem é a agenda: endereço sem nome parece golpe. */
export async function generateMetadata(): Promise<Metadata> {
  const options = await findBookingOptions();
  if (!options?.responsible.professionalName) return {};
  const { title, description } = booking.meta(options.responsible.professionalName);
  const openGraph = { title, description, url: paths.booking, locale: "pt_BR", images: [SHARE_IMAGE] };
  return { title: { absolute: title }, description, openGraph };
}

export default function BookingPage() {
  return bookingPage("first");
}
