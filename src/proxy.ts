import { NextResponse, type NextRequest } from "next/server";
import { createNonce, responseHeaders } from "@/infrastructure/security/response-headers";

const CSP = "Content-Security-Policy";
/** Arquivo não tem script, e há leitor de PDF que não abre debaixo de `default-src 'none'`. */
const FILE = /^\/(consulta\/calendario|painel\/consultas\/[^/]+\/pdf)$/;

const KB = 1024;
const LARGEST = 100 * KB;
/** A anotação tem até 20 mil letras, e uma letra pode ocupar seis bytes no caminho. */
const LARGEST_NOTE = 128 * KB;

/** Pedido sem tamanho declarado passa aqui e para no `bodySizeLimit` do next.config.ts. */
const isTooLarge = ({ nextUrl, headers }: NextRequest) =>
  Number(headers.get("content-length")) > (/^\/painel(\/|$)/.test(nextUrl.pathname) ? LARGEST_NOTE : LARGEST);

/** Os cabeçalhos de toda página. Quem decide se a pessoa pode ver o que pediu é cada página, e não isto aqui. */
export function proxy(request: NextRequest) {
  if (isTooLarge(request)) return new NextResponse(null, { status: 413, headers: { "Cache-Control": "no-store" } });
  const { pathname } = request.nextUrl;
  const { [CSP]: policy = "", ...others } = responseHeaders({
    path: pathname,
    nonce: createNonce(),
    production: process.env.NODE_ENV === "production",
    https: !process.env.APP_URL?.startsWith("http://"),
  });
  const forwarded = new Headers(request.headers);
  // É daqui que o Next tira o nonce para os scripts dele.
  forwarded.set(CSP, policy);
  // O mesmo número na trilha de acesso e no log. O que o visitante mandar não vale.
  forwarded.set("x-request-id", crypto.randomUUID());
  const response = NextResponse.next({ request: { headers: forwarded } });
  for (const [name, value] of Object.entries(others)) response.headers.set(name, value);
  if (!FILE.test(pathname)) response.headers.set(CSP, policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static/|scenes/|brand/|icon\\.svg$|apple-icon\\.png$|opengraph-image\\.jpg$|manifest\\.webmanifest$|robots\\.txt$).*)",
  ],
};
