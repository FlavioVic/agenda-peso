import { createHash } from "node:crypto";
import { globSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type sharpType from "sharp";
import { defineConfig, type Plugin } from "vite";

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const port = Number(/--port[= ](\d+)/.exec(process.argv.join(" "))?.[1] ?? 5173);

const LOOKS = { quality: 84, smartSubsample: true, effort: 5 } as const;

/**
 * As cenas no pacote. Vai só o que o palco pede, e em WebP: nem todo lugar que hospeda uma pasta de arquivos aceita
 * AVIF. A conversão fica guardada pelo conteúdo, porque são centenas de imagens.
 */
function scenes({ from, cache }: { from: string; cache: string }): Plugin {
  // Vem com o Next. Só a montagem usa, e nada dele vai para o pacote.
  const sharp: typeof sharpType = createRequire(import.meta.url)("sharp");

  async function toWebp(source: Buffer): Promise<Buffer> {
    const name = createHash("sha256").update(source).update(JSON.stringify(LOOKS)).digest("hex").slice(0, 20);
    const kept = join(cache, `${name}.webp`);
    try {
      return await readFile(kept);
    } catch {
      const image = await sharp(source).webp(LOOKS).toBuffer();
      await mkdir(cache, { recursive: true });
      await writeFile(kept, image);
      return image;
    }
  }

  return {
    name: "scenes",
    apply: "build",

    transform(code, id) {
      // O endereço padrão é a raiz do servidor, e aqui o produto mora numa pasta qualquer.
      if (/\/features\/stage\/(still-light|bare-stone)\./.test(id))
        return code.replace('assets = "/"', 'assets = "./"');
      if (!id.includes("/features/stage/catalog.")) return null;
      if (!code.includes(".avif")) this.error("O catálogo das cenas não fala mais em .avif: confira esta troca.");
      return code.replaceAll(".avif", ".webp");
    },

    async generateBundle() {
      const files = globSync("scenes/*/{portrait,landscape}/*.{avif,png,webp}", { cwd: from });
      const emit = async (file: string) => {
        const source = await readFile(join(from, file));
        const isAvif = file.endsWith(".avif");
        const fileName = file.replace(/\.avif$/, ".webp");
        this.emitFile({ type: "asset", fileName, source: isAvif ? await toWebp(source) : source });
      };
      await Promise.all(files.map(emit));
    },
  };
}

/**
 * O WebAssembly que mede o PDF vem escrito dentro do próprio arquivo, e mesmo assim ele tenta `fetch` antes de ler.
 * Página que só deixa buscar da própria pasta recusa isso, e o aviso suja o console de quem abrir.
 */
const readsItself: Plugin = {
  name: "yoga-reads-itself",
  apply: "build",
  transform(code, id) {
    if (!id.includes("yoga-wasm-base64")) return null;
    const asks = '"function"!=typeof fetch?Promise.resolve()';
    if (!code.includes(asks)) this.error("O yoga-layout mudou por dentro: confira esta troca.");
    return code.replace(asks, "true?Promise.resolve()");
  },
};

export default defineConfig({
  // Caminhos relativos: a pasta funciona em qualquer subendereço.
  base: "./",
  publicDir: local("../public"),
  // Cada porta tem o seu cache, para vários servidores rodarem ao mesmo tempo nesta pasta.
  cacheDir: local(`../node_modules/.vite/demo-${port}`),
  resolve: { alias: { "@": local("../src") } },
  plugins: [react(), readsItself, scenes({ from: local("../public"), cache: local("../node_modules/.cache/scenes") })],
  server: { host: "127.0.0.1", port, strictPort: true, fs: { allow: [local("..")] } },
  build: { outDir: local("./dist"), emptyOutDir: true, copyPublicDir: false },
});
