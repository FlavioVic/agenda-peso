import type { Metadata } from "next";
import { staffPage } from "@/app/_server/pages";
import { connector } from "@/content/connector";
import { paths, type Path } from "@/features/shell/paths";
import { ConnectScreen } from "@/features/staff/connect";

export const metadata: Metadata = { title: connector.title };

type Query = Record<string, string | string[] | undefined>;

/** O assistente manda a pessoa para cá, com o pedido no endereço, como o OAuth 2.1 descreve. */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const one = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const request = {
    clientId: one("client_id"),
    redirectUri: one("redirect_uri"),
    codeChallenge: one("code_challenge"),
    state: typeof query["state"] === "string" ? query["state"] : null,
  };
  const isStandard = one("response_type") === "code" && one("code_challenge_method") === "S256";
  const texts = Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string");
  // Quem não está dentro digita a senha e volta para este mesmo pedido.
  return staffPage(
    `${paths.connect}?${new URLSearchParams(texts)}` as Path,
    async (staff) => {
      const view = await staff.connectorRequest(request);
      return { initial: isStandard && view.ok ? { request, view: view.value } : null };
    },
    ({ initial }) => <ConnectScreen initial={initial} />,
  );
}
