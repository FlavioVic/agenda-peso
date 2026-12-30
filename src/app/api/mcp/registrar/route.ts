import { oauthReply, tooMany } from "@/app/_server/connector";
import { originOf } from "@/app/_server/device-session";
import { getServer } from "@/app/_server/server";
import { registerConnector } from "@/application/access";
import { limitRequests, TooManyRequests } from "@/application/shared/request";

/** O assistente se apresenta (RFC 7591). Não dá acesso a nada: só diz o nome dele e para onde voltar. */
export async function POST(request: Request): Promise<Response> {
  const server = await getServer();
  try {
    await limitRequests(server.dependencies.limiter, ["connectorRegister", (await originOf(server)).address]);
  } catch (error) {
    if (error instanceof TooManyRequests) return tooMany(error);
    throw error;
  }
  const asked = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const client = registerConnector({
    name: asked?.["client_name"] ?? "Assistente",
    redirects: asked?.["redirect_uris"],
  });
  if (!client) {
    return oauthReply(400, {
      error: "invalid_redirect_uri",
      error_description: "Only known assistants and loopback addresses can connect.",
    });
  }
  return oauthReply(201, {
    client_id: client.clientId,
    client_name: client.name,
    redirect_uris: client.redirects,
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  });
}
