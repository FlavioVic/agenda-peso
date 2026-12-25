import type { NextConfig } from "next";

const ASSET = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const config: NextConfig = {
  poweredByHeader: false,
  // O teto de verdade é o do proxy.ts, que responde 413. Este pega quem não declara o tamanho.
  experimental: { serverActions: { bodySizeLimit: "128kb" } },
  headers: async () => [
    {
      // Sem hash no nome: vale uma hora, e por uma semana a versão velha aparece enquanto a nova chega.
      source: "/:folder(scenes|brand)/:path*",
      headers: [...ASSET, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
    },
    { source: "/_next/static/:path*", headers: ASSET },
  ],
};

export default config;
