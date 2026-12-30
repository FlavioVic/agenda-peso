import type { MetadataRoute } from "next";
import { system } from "@/content/system";
import { welcome } from "@/content/welcome";
import { SHADE } from "@/design/tokens";
import { paths } from "@/features/shell/paths";

/** O ícone na tela inicial do celular. `minimal-ui` mantém a seta de voltar, que quem abre um PDF vai procurar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: paths.home,
    name: system.productName,
    short_name: system.productName,
    description: welcome.description,
    lang: "pt-BR",
    start_url: paths.home,
    scope: paths.home,
    display: "minimal-ui",
    background_color: SHADE.ground,
    theme_color: SHADE.ground,
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: welcome.shortcuts.booking, url: paths.booking },
      { name: welcome.shortcuts.panel, url: paths.today },
    ],
  };
}
