import { createHash, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { connectorSession, redeemConnectorCode, registerConnector, requireConnector } from "@/application/access";
import type { ConnectorRequest, StaffGateway } from "@/application/contracts";
import type { Origin } from "@/application/ports";
import { createStaffUseCases } from "@/application/staff-use-cases";
import { valueOf } from "../steps";
import type { OpenWorld, World } from "../world";

const POLICY = { requireTotp: false };
const ORIGIN: Origin = { address: "10.0.0.9", device: "Claude", requestId: "pedido-do-assistente" };
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

export function connectorCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  /** O que o assistente guarda enquanto a pessoa decide. */
  function begin(redirectUri = CALLBACK, registered = redirectUri) {
    const { clientId } = registerConnector({ name: "Claude", redirects: [registered] })!;
    const codeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
    const request: ConnectorRequest = { clientId, redirectUri, codeChallenge, state: "abc" };
    return { request, clientId, redirectUri, codeVerifier };
  }
  const allow = async ({ request }: ReturnType<typeof begin>) =>
    new URL(valueOf(await staff.allowConnector(request)).redirectTo);
  const redeem = (input: object) => redeemConnectorCode(world.deps, ORIGIN)(input);
  const enter = (token: string) => requireConnector(world.deps, connectorSession(ORIGIN, token), POLICY);

  async function connect() {
    const begun = begin();
    const code = (await allow(begun)).searchParams.get("code")!;
    return valueOf(await redeem({ ...begun, code })).token;
  }

  it("a pessoa vê quem pede e para onde a resposta vai, diz que sim, e a chave abre a agenda", async () => {
    const begun = begin();
    expect(await staff.connectorRequest(begun.request)).toEqual({
      ok: true,
      value: { name: "Claude", host: "claude.ai" },
    });
    const back = await allow(begun);
    expect(`${back.origin}${back.pathname}`).toBe(CALLBACK);
    expect(back.searchParams.get("state")).toBe("abc");
    const { token } = valueOf(await redeem({ ...begun, code: back.searchParams.get("code")! }));
    await expect(enter(token)).resolves.toMatchObject({ device: "Claude", use: "connector" });
    const gateway = createStaffUseCases(world.deps, connectorSession(ORIGIN, token), POLICY);
    expect(await gateway.notices()).toEqual([]);
  });

  it("aparece nos ajustes e na trilha, e desligar ali corta na hora", async () => {
    const token = await connect();
    const [assistant] = (await staff.security()).sessions.filter(({ isAssistant }) => isAssistant);
    expect(assistant).toMatchObject({ device: "Claude", current: false });
    expect((await staff.recentAccess())[0]).toMatchObject({ action: "connector_added" });
    await staff.endSession(assistant!.id);
    await expect(enter(token)).rejects.toMatchObject({ reason: "signed_out" });
  });

  it("vale noventa dias", async () => {
    const token = await connect();
    world.clock.advance(89 * 24 * 60);
    await expect(enter(token)).resolves.toBeDefined();
    world.clock.advance(2 * 24 * 60);
    await expect(enter(token)).rejects.toMatchObject({ reason: "signed_out" });
  });

  describe("o código", () => {
    it("serve uma vez, mesmo com dois pedidos juntos", async () => {
      const begun = begin();
      const code = (await allow(begun)).searchParams.get("code")!;
      const both = await Promise.all([redeem({ ...begun, code }), redeem({ ...begun, code })]);
      expect(both.filter(({ ok }) => ok)).toHaveLength(1);
      expect(await redeem({ ...begun, code })).toEqual({ ok: false, error: "invalid_grant" });
    });

    it("vence em dois minutos, e não aparece como aparelho conectado", async () => {
      const begun = begin();
      const code = (await allow(begun)).searchParams.get("code")!;
      expect((await staff.security()).sessions).toHaveLength(1);
      world.clock.advance(3);
      expect(await redeem({ ...begun, code })).toEqual({ ok: false, error: "invalid_grant" });
    });

    it("não abre com outro segredo, outro cliente nem outro endereço", async () => {
      const begun = begin();
      const code = (await allow(begun)).searchParams.get("code")!;
      const other = begin("https://claude.com/api/mcp/auth_callback");
      for (const change of [
        { codeVerifier: other.codeVerifier },
        { clientId: other.clientId },
        { redirectUri: other.redirectUri },
        { code: "chute" },
        { codeVerifier: undefined },
      ])
        expect(await redeem({ ...begun, code, ...change })).toEqual({ ok: false, error: "invalid_grant" });
      expect(await redeem({ ...begun, code })).toMatchObject({ ok: true });
    });
  });

  it("uma chave nunca vale pela outra: cookie não é chave de assistente, e chave não abre o painel", async () => {
    const token = await connect();
    const browser = await world.staff("outro navegador");
    const cookie = (await browser.session.read()).session!;
    await expect(enter(cookie)).rejects.toMatchObject({ reason: "signed_out" });
    const forged = { ...browser.session, read: async () => ({ session: token, knownDevice: null }) };
    await expect(createStaffUseCases(world.deps, forged, POLICY).notices()).rejects.toMatchObject({
      reason: "signed_out",
    });
    // Nem o código, que ainda não é chave de nada.
    const code = (await allow(begin())).searchParams.get("code")!;
    await expect(enter(code)).rejects.toMatchObject({ reason: "signed_out" });
  });

  it("só volta para assistente conhecido ou para programa na máquina da pessoa", () => {
    const accepted = (address: string) => registerConnector({ name: "X", redirects: [address] }) !== null;
    for (const address of [CALLBACK, "http://localhost:53535/callback", "http://127.0.0.1/callback"])
      expect([address, accepted(address)]).toEqual([address, true]);
    for (const address of [
      "https://claude.ai.invasor.com/callback",
      "https://invasor.com/claude.ai",
      "https://claude.ai@invasor.com/",
      "https://claude.ai:8443/callback",
      "http://claude.ai/callback",
      "http://localhost.invasor.com/",
      "https://localhost/callback",
      "javascript:alert(1)",
      "claude.ai",
    ])
      expect([address, accepted(address)]).toEqual([address, false]);
  });

  it("pedido torto não liga nada, e a porta do programa local pode mudar", async () => {
    const good = begin();
    for (const change of [
      { clientId: "chute" },
      { redirectUri: "https://claude.ai/outro" },
      { codeChallenge: "curto" },
    ]) {
      const request = { ...good.request, ...change };
      expect(await staff.connectorRequest(request)).toEqual({ ok: false, error: "invalid" });
      expect(await staff.allowConnector(request)).toEqual({ ok: false, error: "invalid" });
    }
    const local = begin("http://localhost:61234/callback", "http://localhost/callback");
    expect((await allow(local)).port).toBe("61234");
    const moved = begin("http://localhost:61234/outro", "http://localhost/callback");
    expect(await staff.allowConnector(moved.request)).toEqual({ ok: false, error: "invalid" });
  });
}
