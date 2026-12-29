import { expect, test } from "vitest";
import { newRequest } from "./next-stub";
import { hasPatientLink } from "@/app/_server/device-session";

test("a primeira tela só procura consulta, e só espera o banco, em aparelho que tem o link", async () => {
  newRequest();
  expect(await hasPatientLink()).toBe(false);
  newRequest({ cookies: { "__Host-ap_consulta": "um-link" } });
  expect(await hasPatientLink()).toBe(true);
  newRequest({ cookies: { ap_consulta: "um-link" } });
  expect(await hasPatientLink()).toBe(true);
  newRequest({ cookies: { ap_consulta: "" } });
  expect(await hasPatientLink()).toBe(false);
});
