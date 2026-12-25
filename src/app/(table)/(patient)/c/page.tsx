import type { Metadata } from "next";
import { SHARE_IMAGE } from "@/app/share-image";
import { system } from "@/content/system";
import { OpenPrivateLink } from "./open-private-link";

const { title, description } = system.openingLink;

/** O robô que monta a prévia lê a mesma coisa que todo mundo: que existe uma consulta, e nada sobre ela. */
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: [SHARE_IMAGE] },
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/** Abrir não muda nada. O segredo está depois do `#`, que não chega aqui: quem o lê e o troca é a tela. */
export default function PrivateLinkPage() {
  return <OpenPrivateLink />;
}
