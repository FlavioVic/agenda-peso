import { describe, expect, it } from "vitest";
import { createNonce, responseHeaders } from "@/infrastructure/security/response-headers";

const nonce = "AAAAAAAAAAAAAAAAAAAAAA==";
const headers = (path: string, production = true) => responseHeaders({ path, nonce, production });

describe("cabeçalhos em produção", () => {
  it("traz os valores exatos do requisito S38", () => {
    expect(headers("/painel")).toEqual({
      "Content-Security-Policy":
        `default-src 'none'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'nonce-${nonce}'; ` +
        "style-src-attr 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; " +
        "manifest-src 'self'; worker-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; " +
        "object-src 'none'; upgrade-insecure-requests",
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "same-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    });
  });

  it("só a porta e a agenda podem aparecer em buscador", () => {
    for (const path of ["/", "/marcar"]) expect(headers(path)).not.toHaveProperty("X-Robots-Tag");
    for (const path of ["/c", "/marcarei", "/consulta", "/anamnese", "/entrar", "/painel/avisos", "//"]) {
      expect(headers(path)).toHaveProperty("X-Robots-Tag", "noindex, nofollow");
    }
  });

  it("o link privado não conta a ninguém de onde a pessoa veio", () => {
    expect(headers("/c")["Referrer-Policy"]).toBe("no-referrer");
    expect(headers("/c/")["Referrer-Policy"]).toBe("no-referrer");
    expect(headers("/consulta")["Referrer-Policy"]).toBe("same-origin");
  });

  it("nunca libera eval nem script solto", () => {
    expect(headers("/")["Content-Security-Policy"]).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|http:|\*/);
  });
});

describe("cabeçalhos em desenvolvimento", () => {
  it("libera o que o Next pede para recarregar sozinho e não força HTTPS", () => {
    const development = headers("/painel", false);
    const policy = development["Content-Security-Policy"]!;
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("connect-src 'self' ws:");
    expect(policy).not.toContain("upgrade-insecure-requests");
    expect(development).not.toHaveProperty("Strict-Transport-Security");
  });
});

describe("nonce", () => {
  it("tem 16 bytes e muda a cada resposta", () => {
    const made = Array.from({ length: 500 }, createNonce);
    expect(new Set(made).size).toBe(500);
    for (const value of made) expect(Buffer.from(value, "base64")).toHaveLength(16);
  });

  it("não deixa texto estranho entrar na política", () => {
    for (const bad of ["", "abc", "x'; script-src *", `${nonce}; img-src *`]) {
      expect(() => responseHeaders({ path: "/", nonce: bad, production: true })).toThrow();
    }
  });
});
