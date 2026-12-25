import { fileURLToPath } from "node:url";
import sharp, { type Sharp } from "sharp";

const SIZE = { width: 960, height: 600 };
const scene = (file: string) =>
  sharp(fileURLToPath(new URL(`../../public/scenes/booking/landscape/${file}`, import.meta.url))).resize(SIZE);

/** As peças que saem do Blender e o que o navegador faz com elas, para `docs/cena.md`. */
export async function sceneLayers(fileOf: (name: string) => string): Promise<string[]> {
  const layers: Record<string, Sharp> = {
    "cena-ceu": scene("amb.avif"),
    "cena-sol": scene("key-1050.avif"),
    "cena-altura": scene("height.png").normalise(),
    "cena-pronta": scene("poster-1050.webp"),
  };
  for (const [name, layer] of Object.entries(layers)) await layer.webp({ quality: 80 }).toFile(fileOf(name));
  return Object.keys(layers);
}
