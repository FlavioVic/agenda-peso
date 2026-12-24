import { expect, it } from "vitest";
import { codeOf } from "@/infrastructure/log";

const coded = (message: string, code: string) => Object.assign(new Error(message), { code });

it("diz o nome e o código do erro, e acha o código na causa", () => {
  expect(codeOf(coded("Rosa", "23505"))).toBe("Error:23505");
  expect(codeOf(new Error("insert into patients (Rosa)", { cause: coded("Rosa", "ECONNREFUSED") }))).toBe(
    "Error:ECONNREFUSED",
  );
});

it("nunca repete a mensagem, nem quando não há código", () => {
  for (const error of [new Error("Rosa"), new Error("Rosa", { cause: "Rosa" }), "Rosa", null]) {
    expect(codeOf(error)).not.toContain("Rosa");
  }
});
