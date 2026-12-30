import "server-only";
import {
  getOAuthProtectedResourceMetadataUrl,
  hostHeaderValidationResponse,
  OAuthError,
  OAuthErrorCode,
  type OAuthMetadata,
  oauthMetadataResponse,
  originValidationResponse,
  requireBearerAuth,
} from "@modelcontextprotocol/server";
import { AccessDenied, connectorSession, requireConnector } from "@/application/access";
import { createStaffUseCases } from "@/application/staff-use-cases";
import { TooManyRequests } from "@/application/shared/request";
import { slotAt } from "@/domain/scheduling/time";
import { paths } from "@/features/shell/paths";
import type { Server } from "@/infrastructure/composition";
import { codeOf, log } from "@/infrastructure/log";
import { createAgendaHandler } from "@/infrastructure/mcp";
import { originOf } from "./device-session";
import { CONNECTOR_PATH } from "./links";
import { runLater } from "./later";

const SCOPE = "agenda";

const metadataOf = (site: string): OAuthMetadata => ({
  issuer: site,
  authorization_endpoint: `${site}${paths.connect}`,
  token_endpoint: `${site}${CONNECTOR_PATH}/token`,
  registration_endpoint: `${site}${CONNECTOR_PATH}/registrar`,
  scopes_supported: [SCOPE],
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code"],
  token_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
});

const resourceOf = (site: string) => new URL(`${site}${CONNECTOR_PATH}`);

/** Os dois documentos que ensinam o assistente a pedir para entrar. */
export const describeConnector = (request: Request, { environment: { site } }: Server): Response =>
  oauthMetadataResponse(request, { oauthMetadata: metadataOf(site), resourceServerUrl: resourceOf(site) }) ??
  new Response(null, { status: 404 });

/** Um pedido do assistente, já com a chave conferida. */
export async function serveConnector(request: Request, server: Server): Promise<Response> {
  const { dependencies, environment, policy } = server;
  const { hostname } = new URL(environment.site);
  // Página aberta no navegador não chama isto daqui: assistente de verdade fala de servidor para servidor.
  const rejected = hostHeaderValidationResponse(request, [hostname]) ?? originValidationResponse(request, [hostname]);
  if (rejected) return rejected;

  const origin = await originOf(server);
  const resource = resourceOf(environment.site);
  const gate = requireBearerAuth({
    requiredScopes: [SCOPE],
    expectedResource: resource,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resource),
    verifier: {
      async verifyAccessToken(token) {
        try {
          const { id, expiresAt } = await requireConnector(dependencies, connectorSession(origin, token), policy);
          return {
            token,
            clientId: id,
            scopes: [SCOPE],
            expiresAt: Math.floor(Date.parse(expiresAt) / 1000),
            resource,
          };
        } catch (error) {
          if (error instanceof AccessDenied) throw new OAuthError(OAuthErrorCode.InvalidToken, "Chave que não vale.");
          throw error;
        }
      },
    },
  });
  try {
    const caller = await gate(request);
    if (caller instanceof Response) return caller;
    const handler = createAgendaHandler({
      staff: createStaffUseCases(dependencies, connectorSession(origin, caller.token), policy),
      today: slotAt(dependencies.clock.now()).day,
      newId: () => dependencies.ids.next(),
      onChange: () => runLater(server),
      onError: (tool, error) =>
        log({ level: "error", route: `mcp ${tool}`, requestId: origin.requestId, code: codeOf(error) }),
    });
    return await handler.fetch(request, { authInfo: caller });
  } catch (error) {
    if (error instanceof TooManyRequests) return tooMany(error);
    throw error;
  }
}

export const tooMany = ({ retryAt }: TooManyRequests) =>
  Response.json(
    { error: "too_many_requests" },
    {
      status: 429,
      headers: { "Retry-After": String(Math.max(1, Math.ceil((Date.parse(retryAt) - Date.now()) / 1000))) },
    },
  );

/** Resposta de OAuth nunca fica guardada no caminho. */
export const oauthReply = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
