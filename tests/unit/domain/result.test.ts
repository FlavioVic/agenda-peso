import { expect, test } from "vitest";
import { fail, isFailure, ok } from "@/domain/result";

test("atravessa a rede sem perder nada", () => {
  const results = [
    ok(null),
    ok({ day: "2027-03-15" }),
    fail("invalid_phone", { fieldId: "phone" }),
    fail("locked", { retryAt: "2027-03-15T13:45:00.000Z" }),
  ];
  expect(JSON.parse(JSON.stringify(results))).toEqual(results);
});

test("isFailure só reconhece uma recusa de verdade", () => {
  expect(isFailure(fail("conflict"))).toBe(true);
  for (const value of [ok(null), null, undefined, "erro", { ok: false }, { error: "x" }, []]) {
    expect(isFailure(value)).toBe(false);
  }
});
