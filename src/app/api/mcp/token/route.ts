import { oauthReply, tooMany } from "@/app/_server/connector";
import { originOf } from "@/app/_server/device-session";
import { getServer } from "@/app/_server/server";
import { redeemConnectorCode } from "@/application/access";
import { TooManyRequests } from "@/application/shared/request";

/** Troca o código que a pessoa autorizou pela chave do assistente. */
export async function POST(request: Request): Promise<Response> {
  const form = new URLSearchParams(await request.text());
  if (form.get("grant_type") !== "authorization_code") return oauthReply(400, { error: "unsupported_grant_type" });
  const server = await getServer();
  try {
    const { dependencies } = server;
    const redeemed = await redeemConnectorCode(
      dependencies,
      await originOf(server),
    )({
      code: form.get("code"),
      codeVerifier: form.get("code_verifier"),
      clientId: form.get("client_id"),
      redirectUri: form.get("redirect_uri"),
    });
    if (!redeemed.ok) return oauthReply(400, { error: redeemed.error });
    const { token, expiresAt } = redeemed.value;
    return oauthReply(200, {
      access_token: token,
      token_type: "Bearer",
      expires_in: Math.floor((Date.parse(expiresAt) - Date.parse(dependencies.clock.now())) / 1000),
      scope: "agenda",
    });
  } catch (error) {
    if (error instanceof TooManyRequests) return tooMany(error);
    throw error;
  }
}
