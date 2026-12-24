import type { MetadataRoute } from "next";

/** O que não é para aparecer na busca diz isso no próprio cabeçalho, e o robô precisa entrar para ler. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" } };
}
