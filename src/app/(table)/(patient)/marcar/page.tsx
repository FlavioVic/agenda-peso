import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { busy, findBookingOptions } from "@/app/_server/pages";
import { SHARE_IMAGE } from "@/app/share-image";
import { booking } from "@/content/booking";
import { BookingScreen } from "@/features/booking";
import { paths } from "@/features/shell/paths";

/** A prévia do link diz de quem é a agenda: endereço sem nome parece golpe. */
export async function generateMetadata(): Promise<Metadata> {
  const options = await findBookingOptions();
  if (!options?.responsible.professionalName) return {};
  const { title, description } = booking.meta(options.responsible.professionalName);
  const openGraph = { title, description, url: paths.booking, locale: "pt_BR", images: [SHARE_IMAGE] };
  return { title: { absolute: title }, description, openGraph };
}

export default async function BookingPage() {
  const options = await findBookingOptions();
  // Recém-instalado, ainda sem dizer quem atende: ninguém marca com ninguém.
  if (options?.responsible.professionalName === "") redirect(paths.signIn);
  return options ? <BookingScreen initial={options} /> : busy();
}
