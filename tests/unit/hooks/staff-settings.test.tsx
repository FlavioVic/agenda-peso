// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { security, settings as words } from "@/content/settings";
import { system } from "@/content/system";
import { RecoveryCodes } from "@/features/staff/settings/recovery-codes";
import { TurnOn } from "@/features/staff/settings/turn-on";
import { useSettings } from "@/features/staff/settings/use-settings";
import { SecondFactorScreen } from "@/features/sign-in/second-factor-screen";
import { openClinic } from "../staff-agenda/clinic";
import { mount, mountHook, NOW } from "./render";

vi.mock("@/features/stage", () => ({ Stage: ({ children }: { children: ReactNode }) => children }));

const openTab = async (gateway: StaffGateway) => {
  const { now } = await mountHook(gateway, useSettings, await gateway.settings());
  return {
    now,
    setCity: (city: string) =>
      act(async () => now().change((draft) => ({ ...draft, practice: { ...draft.practice, city } }))),
    setHorizon: (horizonDays: number) =>
      act(async () => now().change((draft) => ({ ...draft, rules: { ...draft.rules, horizonDays } }))),
    submit: () => act(() => now().submit()),
  };
};

describe("Ajustes em duas janelas", () => {
  test("a segunda avisa, guarda o que foi mexido, e salvar de novo junta os dois", async () => {
    const { gateway } = await openClinic(NOW);
    const [first, second] = [await openTab(gateway), await openTab(gateway)];
    await first.setCity("Campinas");
    await second.setHorizon(40);
    await first.submit();
    expect(first.now().isSaved).toBe(true);

    await second.submit();
    expect(second.now().problem).toBe(words.errors.conflict);
    expect(second.now().draft).toMatchObject({ practice: { city: "Campinas" }, rules: { horizonDays: 40 } });
    expect((await gateway.settings()).rules.horizonDays).not.toBe(40);

    await second.submit();
    expect(second.now().isSaved).toBe(true);
    expect(await gateway.settings()).toMatchObject({ practice: { city: "Campinas" }, rules: { horizonDays: 40 } });
  });

  test("a mesma janela salva duas vezes seguidas sem esbarrar em si mesma", async () => {
    const { gateway } = await openClinic(NOW);
    const tab = await openTab(gateway);
    for (const city of ["Campinas", "Santos"]) {
      await tab.setCity(city);
      await tab.submit();
      expect(tab.now().isSaved).toBe(true);
    }
    expect((await gateway.settings()).practice.city).toBe("Santos");
  });
});

describe("ligar o código", () => {
  const setup = { secret: "ABCDEFGH", otpauthUrl: "otpauth://totp/x" };
  const createGateway = () => ({
    beginTotp: vi.fn(async (password: string) =>
      password === "certa" ? { ok: true as const, value: setup } : { ok: false as const, error: "wrong" as const },
    ),
  });
  const password = (host: HTMLElement) => host.querySelector<HTMLInputElement>('input[type="password"]')!;

  test("em Ajustes, a senha vem antes do QR", async () => {
    const staff = createGateway();
    const { host, press, type, text } = await mount(staff, <TurnOn onDone={() => {}} />);
    await press(new RegExp(security.totp.turnOn));
    await type(password(host), "chute");
    await press(new RegExp(security.totp.askPassword));
    expect(text()).toContain(security.password.errors.wrong);
    expect(host.querySelector("svg[role=img]")).toBeNull();
    await type(password(host), "certa");
    await press(new RegExp(security.totp.askPassword));
    expect(host.querySelector("svg[role=img]")).not.toBeNull();
    expect(staff.beginTotp).toHaveBeenCalledTimes(2);
  });

  test("onde ele é obrigatório também, com a hora de voltar quando trava", async () => {
    const retryAt = "2027-01-12T12:25:30.000Z";
    const beginTotp = async () => ({ ok: false as const, error: "locked" as const, retryAt });
    const { host, press, type, text } = await mount({ beginTotp }, <SecondFactorScreen onDone={() => {}} />);
    await type(password(host), "chute");
    await press(new RegExp(security.totp.turnOn));
    expect(text()).toContain(security.password.errors.locked(9 * 60 + 26));
  });

  test("o navegador não deixou copiar os códigos: a tela diz como, em vez de calar", async () => {
    vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: undefined } }));
    const { press, text } = await mount({}, <RecoveryCodes codes={["ABCDE12345"]} onDone={() => {}} />);
    await press(new RegExp(security.totp.recovery.copy));
    expect(text()).toContain(system.copyByHand);
    vi.unstubAllGlobals();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  });
});
