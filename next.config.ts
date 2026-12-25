import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

const ASSET = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

/** As cenas não têm hash no nome: o de todas juntas vai no endereço de cada uma, por `layerPath`. */
function versionOfScenes(): string {
  const hash = createHash("sha256");
  for (const file of globSync("public/scenes/**/*.{avif,webp,png}").sort())
    hash.update(file).update(readFileSync(file));
  return hash.digest("hex").slice(0, 10);
}

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // Em desenvolvimento o Next imprime os argumentos das ações: senha e link do paciente entre eles.
  logging: { serverFunctions: false },
  // O teto de verdade é o do proxy.ts, que responde 413. Este pega quem não declara o tamanho.
  experimental: { serverActions: { bodySizeLimit: "128kb" } },
  env: { SCENES_VERSION: versionOfScenes() },
  headers: async () => [
    {
      // Sem versão no endereço: vale uma hora, e por uma semana a versão velha aparece enquanto a nova chega.
      source: "/:folder(scenes|brand)/:path*",
      headers: [...ASSET, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
    },
    {
      source: "/scenes/:path*",
      has: [{ type: "query", key: "v" }],
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    },
    { source: "/_next/static/:path*", headers: ASSET },
  ],
};

export default config;
