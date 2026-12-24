import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { watchOtherTabs } from "../../../demo/other-tabs";
import { LABEL_KEY } from "../../../demo/practice";

let page: EventTarget;
beforeEach(() => vi.stubGlobal("window", (page = new EventTarget())));
afterEach(() => vi.unstubAllGlobals());

const change = (oldValue: object | null, newValue: object | null, key = "agenda-peso:data") => {
  const text = (value: object | null) => value && JSON.stringify(value);
  page.dispatchEvent(Object.assign(new Event("storage"), { key, oldValue: text(oldValue), newValue: text(newValue) }));
};

test("avisa quando a agenda muda, e não quando a outra aba só leu", () => {
  const listener = vi.fn();
  const stop = watchOtherTabs(listener);
  const before = { appointments: [], audit: [], sessions: [] };

  change(before, { ...before, audit: [{ id: "1" }], sessions: [{ id: "1" }] });
  change(before, { appointments: [1] }, "agenda-peso:limits");
  expect(listener).not.toHaveBeenCalled();

  change(before, { ...before, appointments: [{ id: "1" }] });
  expect(listener).toHaveBeenCalledOnce();

  stop();
  change(before, { ...before, appointments: [{ id: "2" }] });
  expect(listener).toHaveBeenCalledOnce();
});

test("a outra aba recomeçou: espera o consultório novo ficar pronto", () => {
  const listener = vi.fn();
  watchOtherTabs(listener);
  change({ appointments: [1] }, null);
  change(null, { appointments: [2] });
  expect(listener).not.toHaveBeenCalled();
  change({ version: "1" }, { version: "2" }, LABEL_KEY);
  expect(listener).toHaveBeenCalledOnce();
  change({ appointments: [2] }, { appointments: [3] });
  expect(listener).toHaveBeenCalledTimes(2);
});
