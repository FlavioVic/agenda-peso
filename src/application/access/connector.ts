import { z } from "zod";
import type { ConnectorRequest, StaffGateway } from "@/application/contracts";
import type { Dependencies, Origin, StaffSession, TokenService } from "@/application/ports";
import { limitRequests } from "@/application/shared/request";
import { fail, ok, type Result } from "@/domain/result";
import { addMinutes } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { type AccessPolicy, requireStaff } from "./sessions";
import { trailEntry } from "./trail";

/*
 * Ligar um assistente de IA à agenda, por OAuth 2.1 com PKCE, como o MCP pede. A pessoa cola o endereço no assistente,
 * entra no painel como sempre e diz que sim.
 *
 * Não há tabela nova. A chave do assistente é uma sessão como a do navegador, com outro uso: aparece em "Aparelhos
 * conectados", cai junto quando a senha muda e se desliga ali.
 */

const DAYS_CONNECTED = 90;
const MINUTES_TO_REDEEM = 2;

/**
 * Para onde a resposta pode voltar. O registro é aberto a qualquer um, como o padrão pede, e sem esta lista um link
 * malicioso levaria a chave da agenda para fora com um único toque em "Ligar".
 */
const ASSISTANT_HOSTS = new Set(["claude.ai", "claude.com", "chatgpt.com"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isAssistantAddress(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const url = new URL(text);
  if (url.username || url.password || url.hash) return false;
  // Programa na máquina da própria pessoa, como o Claude Code.
  if (url.protocol === "http:") return LOOPBACK.has(url.hostname);
  return url.protocol === "https:" && url.port === "" && ASSISTANT_HOSTS.has(url.hostname);
}

const registration = z.object({
  name: z
    .string()
    .transform((text) =>
      text
        .replace(/[\p{C}\s]+/gu, " ")
        .trim()
        .slice(0, 40),
    )
    .pipe(z.string().min(1)),
  redirects: z.array(z.string().max(300).refine(isAssistantAddress)).min(1).max(5),
});
export type ConnectorClient = z.infer<typeof registration>;

/**
 * O próprio id leva o cadastro dentro. Não é segredo nem prova de nada: quem confere é a pessoa, na tela, e a lista de
 * endereços acima.
 */
export function registerConnector(input: unknown): (ConnectorClient & { clientId: string }) | null {
  const client = registration.safeParse(input).data;
  return client ? { ...client, clientId: toBase64Url(new TextEncoder().encode(JSON.stringify(client))) } : null;
}

export function readClient(clientId: string): ConnectorClient | null {
  try {
    const text = new TextDecoder().decode(fromBase64Url(clientId));
    return registration.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Programa na máquina da pessoa abre uma porta livre a cada vez: ela pode ser outra, o resto não. */
function isRegistered({ redirects }: ConnectorClient, redirectUri: string): boolean {
  if (redirects.includes(redirectUri)) return true;
  if (!isAssistantAddress(redirectUri)) return false;
  const withoutPort = (text: string) => {
    const url = new URL(text);
    url.port = "";
    return url.href;
  };
  return (
    LOOPBACK.has(new URL(redirectUri).hostname) &&
    redirects.some((known) => withoutPort(known) === withoutPort(redirectUri))
  );
}

const requestSchema = z.object({
  clientId: z.string().max(4000),
  redirectUri: z.string().max(300),
  /** S256 em base64url. O `plain` do padrão antigo não entra. */
  codeChallenge: z.string().regex(/^[\w-]{43}$/),
  state: z.string().max(2000).nullable(),
});

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "limiter">;
type ConnectorMethods = Pick<StaffGateway, "connectorRequest" | "allowConnector">;

export function createConnectorMethods(deps: Deps, session: StaffSession, policy: AccessPolicy): ConnectorMethods {
  const check = (input: unknown): Result<{ request: ConnectorRequest; client: ConnectorClient }, "invalid"> => {
    const request = requestSchema.safeParse(input).data;
    const client = request && readClient(request.clientId);
    return request && client && isRegistered(client, request.redirectUri) ? ok({ request, client }) : fail("invalid");
  };
  return {
    async connectorRequest(input) {
      await requireStaff(deps, session, policy);
      const checked = check(input);
      if (!checked.ok) return checked;
      const { request, client } = checked.value;
      return ok({ name: client.name, host: new URL(request.redirectUri).hostname });
    },

    async allowConnector(input) {
      await requireStaff(deps, session, policy);
      const checked = check(input);
      if (!checked.ok) return checked;
      const { request, client } = checked.value;
      const { clock, ids, tokens, unitOfWork } = deps;
      const now = clock.now();
      const code = tokens.create();
      const hash = await hashCode(tokens, { ...request, code });
      const expiresAt = addMinutes(now, MINUTES_TO_REDEEM);
      await unitOfWork.run(({ sessions }) =>
        sessions.add({
          id: ids.next(),
          hash,
          use: "code",
          device: client.name,
          startedAt: now,
          expiresAt,
          idleUntil: null,
        }),
      );
      const back = new URL(request.redirectUri);
      back.searchParams.set("code", code);
      if (request.state !== null) back.searchParams.set("state", request.state);
      return ok({ redirectTo: back.href });
    },
  };
}

/** O código só abre com tudo o que veio junto dele: outro cliente, outro endereço ou outro segredo dão outro hash. */
const hashCode = (
  tokens: TokenService,
  { code, codeChallenge, clientId, redirectUri }: Omit<ConnectorRequest, "state"> & { code: string },
) => tokens.hash(["connector", code, codeChallenge, clientId, redirectUri].join("\n"));

const redemption = z.object({
  code: z.string().max(200),
  codeVerifier: z.string().regex(/^[\w.~-]{43,128}$/),
  clientId: z.string().max(4000),
  redirectUri: z.string().max(300),
});

/** Troca o código pela chave do assistente. Serve uma vez só, e a recusa não diz por quê. */
export const redeemConnectorCode =
  (deps: Deps, origin: Origin) =>
  async (input: unknown): Promise<Result<{ token: string; expiresAt: Instant }, "invalid_grant">> => {
    await limitRequests(deps.limiter, ["connectorToken", origin.address]);
    const asked = redemption.safeParse(input).data;
    if (!asked) return fail("invalid_grant");
    const { clock, ids, tokens, unitOfWork } = deps;
    const codeChallenge = toBase64Url(fromHex(await tokens.hash(asked.codeVerifier)));
    const codeHash = await hashCode(tokens, { ...asked, codeChallenge });
    const token = tokens.create();
    const hash = await tokens.hash(token);
    // Em fila: dois pedidos com o mesmo código não podem sair os dois com uma chave.
    return unitOfWork.changeAgenda(async ({ sessions, audit }) => {
      const now = clock.now();
      const code = await sessions.find(codeHash, now);
      if (code?.use !== "code") return fail("invalid_grant");
      await sessions.end(code.id, now);
      const id = ids.next();
      const expiresAt = addMinutes(now, DAYS_CONNECTED * 24 * 60);
      await sessions.add({
        id,
        hash,
        use: "connector",
        device: code.device,
        startedAt: now,
        expiresAt,
        idleUntil: null,
      });
      const reader = { actor: "professional", sessionId: id, requestId: origin.requestId } as const;
      await audit.append(
        trailEntry(deps, reader, { action: "connector_added", subject: { type: "account", id: null } }),
      );
      return ok({ token, expiresAt });
    });
  };

/** Confere a chave que veio no pedido, a cada chamada. Lança `AccessDenied` quando ela não vale. */
export async function requireConnector(deps: Deps, session: StaffSession, policy: AccessPolicy) {
  const current = await requireStaff(deps, session, policy);
  await limitRequests(deps.limiter, ["connectorCall", current.id]);
  return current;
}

/** O aparelho de quem não tem cookie: só a chave que veio no cabeçalho. */
export const connectorSession = (origin: Origin, token: string): StaffSession => ({
  use: "connector",
  origin,
  read: async () => ({ session: token, knownDevice: null }),
  keep: async () => {},
  forget: async () => {},
});

const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
