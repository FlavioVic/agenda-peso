import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const port = Number(/--port[= ](\d+)/.exec(process.argv.join(" "))?.[1] ?? 5173);

export default defineConfig({
  // Caminhos relativos: a pasta funciona em qualquer subendereço.
  base: "./",
  publicDir: local("../public"),
  // Cada porta tem o seu cache, para vários servidores rodarem ao mesmo tempo nesta pasta.
  cacheDir: local(`../node_modules/.vite/demo-${port}`),
  resolve: { alias: { "@": local("../src") } },
  plugins: [react()],
  server: { host: "127.0.0.1", port, strictPort: true, fs: { allow: [local("..")] } },
  build: { outDir: local("./dist"), emptyOutDir: true },
});
