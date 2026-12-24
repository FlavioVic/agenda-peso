import type { Metadata } from "next";
import { busy, findBookingOptions } from "@/app/_server/pages";
import { booking } from "@/content/booking";
import { BookingScreen } from "@/features/booking";

/** A prévia do link diz de quem é a agenda: endereço sem nome parece golpe. */
export async function generateMetadata(): Promise<Metadata> {
  const options = await findBookingOptions();
  if (!options) return {};
  const { title, description } = booking.meta(options.responsible.professionalName);
  return { title: { absolute: title }, description, openGraph: { title, description, url: "/", locale: "pt_BR" } };
}

export default async function BookingPage() {
  const options = await findBookingOptions();
  return options ? <BookingScreen initial={options} /> : busy();
}
