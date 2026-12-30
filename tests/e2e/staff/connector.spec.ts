import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { hasNoBarrier } from "../support/axe";
import { anaBooked, NEXT_WEEK } from "../support/people";
import { reads } from "../support/reading";
import { typesPassword } from "../support/staff-steps";
import { expect, test } from "../support/test";

/** O programa na máquina da pessoa, esperando o navegador voltar com a resposta. */
async function waitForAnswer() {
  let arrived: (address: URL) => void;
  const answer = new Promise<URL>((resolve) => void (arrived = resolve));
  const server = createServer((request, response) => {
    response.end("Pode fechar esta aba.");
    arrived(new URL(request.url!, "http://127.0.0.1"));
  });
  await new Promise<void>((resolve) => void server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { redirectUri: `http://127.0.0.1:${port}/callback`, answer, close: () => server.close() };
}

test("liga um assistente pela tela, ele lê a agenda, e desconectar corta o acesso", async ({ page, clinic }) => {
  await anaBooked(clinic, NEXT_WEEK);
  const mcp = `${clinic.url}/api/mcp`;
  const program = await waitForAnswer();

  const registered = await page.request.post(`${mcp}/registrar`, {
    data: { client_name: "Claude Code", redirect_uris: [program.redirectUri] },
  });
  const { client_id } = (await registered.json()) as { client_id: string };
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: program.redirectUri,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: "o mesmo de volta",
  });

  // Quem não está dentro digita a senha e cai de novo no pedido.
  await page.goto(`/painel/conectar?${query}`);
  await reads(page, "Entrar");
  await typesPassword(page);
  await reads(page, "Ligar um assistente?");
  await expect(page.getByText("Claude Code quer usar a sua agenda.")).toBeVisible();
  await expect(page.getByText("A resposta vai para 127.0.0.1.")).toBeVisible();
  await hasNoBarrier(page);
  await page.getByRole("button", { name: "Ligar" }).click();
  const back = await program.answer;
  program.close();
  expect(back.searchParams.get("state")).toBe("o mesmo de volta");

  const exchanged = await page.request.post(`${mcp}/token`, {
    form: {
      grant_type: "authorization_code",
      code: back.searchParams.get("code")!,
      code_verifier: verifier,
      client_id,
      redirect_uri: program.redirectUri,
    },
  });
  const { access_token } = (await exchanged.json()) as { access_token: string };
  const ask = () =>
    fetch(mcp, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_appointments", arguments: { from: NEXT_WEEK.day } },
      }),
    });
  const answered = await ask();
  expect(answered.status).toBe(200);
  expect(await answered.text()).toContain("Ana Souza");

  await page.goto("/painel/ajustes");
  await reads(page, "Ajustes");
  await expect(page.getByText(mcp, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Desconectar Claude Code" }).click();
  await expect(page.getByRole("button", { name: "Desconectar Claude Code" })).toHaveCount(0);
  expect((await ask()).status).toBe(401);
});

test("pedido de endereço desconhecido não mostra botão de ligar", async ({ page }) => {
  await page.goto("/painel/conectar?client_id=chute&redirect_uri=https%3A%2F%2Finvasor.com&response_type=code");
  await reads(page, "Entrar");
  await typesPassword(page);
  await reads(page, "Esse pedido não serve");
  await expect(page.getByRole("button", { name: "Ligar" })).toHaveCount(0);
});
