import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createMinuteClock } from "@/features/shell/minute-clock";

class FakeDocument extends EventTarget {
  hidden = false;

  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let page: FakeDocument;

beforeEach(() => {
  page = new FakeDocument();
  vi.stubGlobal("document", page);
  vi.useFakeTimers({ now: new Date("2027-03-15T13:29:40Z") });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("avisa na virada do minuto, não um minuto depois de assinar", () => {
  const clock = createMinuteClock(Date.now);
  const listener = vi.fn();
  clock.subscribe(listener);

  vi.advanceTimersByTime(19_999);
  expect(listener).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(clock.now()).toBe("2027-03-15T13:30:00.000Z");
  vi.advanceTimersByTime(120_000);
  expect(listener).toHaveBeenCalledTimes(3);
});

test("aba escondida não acorda, e ao voltar acerta a hora na mesma hora", () => {
  const listener = vi.fn();
  createMinuteClock(Date.now).subscribe(listener);

  page.setHidden(true);
  vi.advanceTimersByTime(600_000);
  expect(listener).not.toHaveBeenCalled();

  page.setHidden(false);
  expect(listener).toHaveBeenCalledTimes(1);
});

test("sem ninguém ouvindo, não sobra relógio ligado", () => {
  const stop = createMinuteClock(Date.now).subscribe(() => {});
  stop();
  expect(vi.getTimerCount()).toBe(0);
});
