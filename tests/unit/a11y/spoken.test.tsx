// @vitest-environment jsdom
import { act } from "react";
import { describe, expect, test, vi } from "vitest";
import { agenda } from "@/content/agenda";
import { messageErrors } from "@/content/notices";
import { visit as visitWords } from "@/content/visit";
import { FindPerson } from "@/features/staff/agenda/find-person";
import { SendMessage } from "@/features/staff/shell";
import { SettingLine } from "@/features/staff/settings/setting-line";
import { Notes, useNote } from "@/features/staff/visit/notes";
import { mount } from "../hooks/render";

/** O que o leitor de tela diz sem ninguém sair do lugar. */
const spoken = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="status"], [role="alert"]')].map(({ textContent }) => textContent).join(" ");

describe("o que muda longe do foco é dito", () => {
  test("a busca do encaixe conta quantos achou", async () => {
    vi.useFakeTimers();
    const people = [{ id: "1", name: "Ana Souza", phone: "11912345678", next: null, lastVisit: null, calledOn: null }];
    const staff = { patients: async () => people };
    const form = { query: "ana", known: null, newcomer: null, problems: {}, write() {} };
    const { host } = await mount(staff, <FindPerson form={form} />);
    expect(spoken(host)).toBe("");
    await act(() => vi.advanceTimersByTimeAsync(500));
    vi.useRealTimers();
    expect(spoken(host)).toBe("1 paciente");
  });

  test("a mensagem que não saiu", async () => {
    vi.stubGlobal("open", () => ({ close() {} }));
    const staff = { prepareMessage: async () => ({ ok: false as const, error: "not_found" as const }) };
    const { host } = await mount(staff, <SendMessage appointmentId="1" kind="link" />);
    await act(async () => host.querySelector("button")!.click());
    await act(async () => {});
    expect(spoken(host)).toContain(messageErrors.not_found);
  });

  test("a anotação que não salvou, na mesma região que já existia, e nunca o Salvo", async () => {
    let isOffline = true;
    const note = { text: "", revision: 0, savedAt: null };
    const staff = {
      visit: async () => null,
      saveNote: async () => {
        if (isOffline) throw new TypeError("Failed to fetch");
        return { ok: true as const, value: { revision: 1 } };
      },
    };
    const Page = () => <Notes {...useNote("1", note)} />;
    const { host } = await mount(staff, <Page />);
    const region = host.querySelector('[role="status"]');
    const field = host.querySelector("textarea")!;
    const write = (text: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      });
    await write("Dorme mal");
    await vi.waitFor(() => expect(region?.textContent).toBe(visitWords.note.unsaved));
    isOffline = false;
    await write("Dorme mal desde maio");
    await vi.waitFor(() => expect(host.textContent).toContain("Salvo"));
    expect(region?.isConnected).toBe(true);
    expect(region?.textContent).toBe("");
  });
});

test("os campos de cada linha dos ajustes levam o nome do dia", async () => {
  const { host } = await mount(
    {},
    <SettingLine label="Terça" isOpen onToggle={() => {}}>
      <input aria-label={agenda.fitIn.search} />
    </SettingLine>,
  );
  expect(host.querySelector("input")!.closest('[role="group"]')?.getAttribute("aria-label")).toBe("Terça");
});
