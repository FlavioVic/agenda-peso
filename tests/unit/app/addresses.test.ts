import { expect, it } from "vitest";
import { createLinks } from "@/app/_server/links";
import { destinationIn, signInFor } from "@/features/sign-in/destination";

it("o segredo do link vem depois do #, que não chega a servidor nenhum", () => {
  const { pathname, search, hash } = new URL(createLinks("https://agenda.example.com").privateLink("segredo"));
  expect({ pathname, search, hash }).toEqual({ pathname: "/c", search: "", hash: "#segredo" });
});

it("depois da senha volta para onde a pessoa ia", () => {
  expect(destinationIn(signInFor("/painel/consultas/0a1b-2c"))).toBe("/painel/consultas/0a1b-2c");
  const asked = "/painel/conectar?client_id=abc_-&redirect_uri=http%3A%2F%2Flocalhost%3A5353%2Fcallback" as const;
  expect(destinationIn(signInFor(asked))).toBe(asked);
  expect(destinationIn("/entrar")).toBe("/painel");
});

it.each(["https://exemplo.com", "//exemplo.com", "/painel//exemplo.com", "/painel/../c", "/painel\\x", "/consulta"])(
  "não leva para %s, que alguém escreveu no endereço",
  (wanted) => expect(destinationIn(`/entrar?depois=${encodeURIComponent(wanted)}`)).toBe("/painel"),
);
