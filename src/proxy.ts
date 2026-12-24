import { NextResponse, type NextRequest } from "next/server";
import { createNonce, responseHeaders } from "@/infrastructure/security/response-headers";

const CSP = "Content-Security-Policy";
/** Arquivo não tem script, e há leitor de PDF que não abre debaixo de `default-src 'none'`. */
const FILE = /^\/(consulta\/calendario|painel\/consultas\/[^/]+\/pdf)$/;

/** Os cabeçalhos de toda página. Quem decide se a pessoa pode ver o que pediu é cada página, e não isto aqui. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { [CSP]: policy = "", ...others } = responseHeaders({
    path: pathname,
    nonce: createNonce(),
    production: process.env.NODE_ENV === "production",
  });
  const forwarded = new Headers(request.headers);
  // É daqui que o Next tira o nonce para os scripts dele.
  forwarded.set(CSP, policy);
  const response = NextResponse.next({ request: { headers: forwarded } });
  for (const [name, value] of Object.entries(others)) response.headers.set(name, value);
  if (!FILE.test(pathname)) response.headers.set(CSP, policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static/|scenes/|brand/|icon\\.svg$|apple-icon\\.png$|opengraph-image\\.jpg$|robots\\.txt$).*)"],
};
