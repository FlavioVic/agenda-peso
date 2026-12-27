import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { called } from "@/features/staff/agenda/called";

const dalva = { id: "9e4da000-0000-4000-8001-000000000026", name: "Dalva", phone: "11987650026", lastVisit: null };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("a pessoa que a ficha mandou marcar chega uma vez só", () => {
  called.leave(dalva);
  expect(called.take()).toEqual(dalva);
  expect(called.take()).toBeNull();
});

test("quem desistiu no caminho não aparece num encaixe aberto muito depois", () => {
  called.leave(dalva);
  vi.advanceTimersByTime(60_001);
  expect(called.take()).toBeNull();
});
