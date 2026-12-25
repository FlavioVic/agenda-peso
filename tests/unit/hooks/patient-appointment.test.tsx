// @vitest-environment jsdom
import type { ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { appointment as words } from "@/content/appointment";
import { AppointmentScreen } from "@/features/appointment";
import { appointment } from "../appointment/sample";
import { mountFor } from "./render";

vi.mock("@/features/stage", () => ({ Stage: ({ children }: { children: ReactNode }) => children }));

test("depois de esconder as respostas, a tela não oferece esconder de novo", async () => {
  const lockAnswers = vi.fn(async () => {});
  const patient = { lockAnswers, privateLink: async () => "https://exemplo.com.br/c/abc" };
  const initial = { ...appointment, day: "2027-01-20", intake: "sent" as const };
  const screen = await mountFor({ patient }, <AppointmentScreen initial={initial} />);
  expect(screen.text()).toContain(words.hide.open);

  await screen.press(new RegExp(words.hide.open));
  await screen.press(new RegExp(`^(${words.hide.confirm})+$`));
  expect(lockAnswers).toHaveBeenCalledOnce();
  expect(screen.text()).toContain(words.hide.done);
  expect(screen.text()).not.toContain(words.hide.open);
  expect(screen.text()).toContain(words.wrongPerson.open);
});
