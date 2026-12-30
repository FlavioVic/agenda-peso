import { randomBytes } from "node:crypto";

interface Response {
  path: string;
  /** De `createNonce`, novo a cada resposta. */
  nonce: string;
  production: boolean;
  /** Falso só no programa montado que roda na própria máquina, em http. */
  https?: boolean;
}

/** O que um buscador pode mostrar: a porta do site e a agenda para marcar. */
const PUBLIC = ["/", "/marcar"];
const NONCE = /^[A-Za-z0-9+/]{22}==$/;

export const createNonce = () => randomBytes(16).toString("base64");

/** Cabeçalhos de toda resposta HTML. A página precisa ser gerada por pedido, senão o nonce não chega a ela. */
export function responseHeaders({ path, nonce, production, https = true }: Response): Record<string, string> {
  if (!NONCE.test(nonce)) throw new Error("Nonce fora do formato de createNonce.");
  const isPrivateLink = path === "/c" || path.startsWith("/c/");
  return {
    "Content-Security-Policy": contentSecurityPolicy(nonce, production, https),
    ...(production && { "Strict-Transport-Security": "max-age=63072000; includeSubDomains" }),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": isPrivateLink ? "no-referrer" : "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "private, no-store",
    ...(!PUBLIC.includes(path) && { "X-Robots-Tag": "noindex, nofollow" }),
  };
}

function contentSecurityPolicy(nonce: string, production: boolean, https: boolean): string {
  return [
    "default-src 'none'",
    // O Next recarrega a página sozinho em desenvolvimento com eval e WebSocket.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${production ? "" : " 'unsafe-eval'"}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${production ? "" : " ws:"}`,
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    // O Safari obedece até em 127.0.0.1: sem https ali, a página abriria sem estilo e sem script.
    ...(production && https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
