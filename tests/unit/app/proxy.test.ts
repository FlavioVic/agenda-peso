import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { config, proxy } from "@/proxy";

const CSP = "content-security-policy";
const answer = (path: string) => proxy(new NextRequest(`https://agenda.example.com${path}`));
const matches = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("cabeçalhos", () => {
  it("o nonce que vai na página é o mesmo que o Next recebe, e muda a cada pedido", () => {
    const [first, second] = [answer("/"), answer("/")];
    expect(first.headers.get(CSP)).toMatch(/'nonce-[\w+/]{22}=='/);
    expect(first.headers.get(`x-middleware-request-${CSP}`)).toBe(first.headers.get(CSP));
    expect(second.headers.get(CSP)).not.toBe(first.headers.get(CSP));
  });

  it("em produção não há eval", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(answer("/").headers.get(CSP)).not.toContain("unsafe-eval");
    vi.unstubAllEnvs();
  });

  it("só o programa montado que roda em http na própria máquina não troca o endereço por https", () => {
    vi.stubEnv("NODE_ENV", "production");
    const upgrades = (address: string | undefined) => {
      vi.stubEnv("APP_URL", address);
      return answer("/").headers.get(CSP)!.includes("upgrade-insecure-requests");
    };
    expect(upgrades("http://127.0.0.1:3000")).toBe(false);
    expect(upgrades("https://agenda.example.com")).toBe(true);
    expect(upgrades(undefined)).toBe(true);
    vi.unstubAllEnvs();
  });

  it("só a primeira página aparece na busca, e a porta do link não conta de onde veio", () => {
    expect(answer("/").headers.get("x-robots-tag")).toBeNull();
    for (const path of ["/c", "/consulta", "/entrar", "/painel"]) {
      expect(answer(path).headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
    }
    expect(answer("/c").headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("arquivo leva tudo menos a CSP, que é de página", () => {
    for (const path of ["/painel/consultas/1/pdf", "/consulta/calendario"]) {
      expect(answer(path).headers.get(CSP), path).toBeNull();
      expect(answer(path).headers.get("cache-control"), path).toBe("private, no-store");
      expect(answer(path).headers.get("x-content-type-options"), path).toBe("nosniff");
    }
  });

  it("o número do pedido é nosso, e muda a cada um", () => {
    const numbered = () =>
      proxy(new NextRequest("https://agenda.example.com/", { headers: { "x-request-id": "de fora" } })).headers.get(
        "x-middleware-request-x-request-id",
      );
    const [first, second] = [numbered(), numbered()];
    expect(first).toMatch(/^[\da-f-]{36}$/);
    expect(second).not.toBe(first);
  });

  it("passa por aqui tudo o que não é arquivo público", () => {
    for (const path of ["/", "/c", "/painel/consultas/1/pdf", "/api/avisos/despachar", "/scenes", "/icon.svg/x"]) {
      expect(matches(path), path).toBe(true);
    }
    for (const path of ["/_next/static/a.js", "/scenes/booking/portrait/amb.avif", "/icon.svg", "/robots.txt"]) {
      expect(matches(path), path).toBe(false);
    }
  });
});

describe("tamanho do pedido", () => {
  const post = (path: string, bytes: number) => {
    const headers = { "content-length": String(bytes), "next-action": "qualquer" };
    return proxy(new NextRequest(`https://agenda.example.com${path}`, { method: "POST", headers })).status;
  };
  const KB = 1024;

  it.each(["/", "/c", "/anamnese", "/consulta", "/entrar", "/painelzinho"])("%s aceita até 100 KB", (path) => {
    expect([post(path, 100 * KB), post(path, 101 * KB)]).toEqual([200, 413]);
  });

  it("no painel cabe a anotação mais comprida, e não muito mais", () => {
    const longest = JSON.stringify(["id", { text: "\u0001".repeat(20_000), revision: 1 }]).length;
    expect(longest).toBeGreaterThan(100 * KB);
    expect(post("/painel/consultas/1", longest)).toBe(200);
    expect(post("/painel/consultas/1", 129 * KB)).toBe(413);
  });
});
