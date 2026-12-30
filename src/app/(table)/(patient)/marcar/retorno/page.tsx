import { bookingPage } from "@/app/_server/booking-page";

export { generateMetadata } from "../page";

export default function BookReturnPage() {
  return bookingPage("return");
}
