// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import { visit as words } from "@/content/visit";
import { system } from "@/content/system";
import { useMeasures } from "@/features/staff/patients/use-measures";
import { LinkTools } from "@/features/staff/visit/link-tools";
import { openClinic } from "../staff-agenda/clinic";
import { losingAnswer, mount, mountHook, NOW } from "./render";

test("medidas: a resposta se perdeu, e o segundo toque não anota de novo", async () => {
  const { gateway } = await openClinic(NOW);
  const [person] = await gateway.patients("");
  const weights = async () =>
    (await gateway.patient(person!.id))!.measures.find(({ id }) => id === "weight")?.points.length ?? 0;
  const before = await weights();
  const lossy = { ...gateway, addMeasurements: losingAnswer(gateway.addMeasurements) };
  const { now } = await mountHook(lossy, (id: string) => useMeasures(id), person!.id);
  const type = (value: string) =>
    act(async () =>
      now()
        .fields.find(({ id }) => id === "weight")!
        .onChange(value),
    );
  const save = () => act(async () => void (await now().save("2027-01-12")));

  await type("71,4");
  await save();
  expect(now().problem).toBe(system.unexpected);
  await save();
  expect(now().problem).toBeNull();
  expect(await weights()).toBe(before + 1);
  // Lista salva; a próxima é outra, mesmo com o mesmo número.
  await save();
  expect(await weights()).toBe(before + 2);
});

test("gerar outro link sem licença para copiar: o link novo aparece escrito", async () => {
  vi.stubGlobal("open", () => ({ close() {}, location: { replace() {} } }));
  const link = "https://agenda.example.com/c#abc";
  const staff = {
    renewPrivateLink: async () => link,
    prepareMessage: async () => ({
      ok: true as const,
      value: { noticeId: "1", text: "oi", whatsappUrl: "https://wa.me/1" },
    }),
  };
  const { host, press, text } = await mount(staff, <LinkTools appointmentId="1" onDone={() => {}} />);
  await act(async () => host.querySelector("button")!.click());
  await press(new RegExp(words.link.wrongPerson.slice(0, 10)));
  await press(new RegExp(`^${words.link.renew}`));
  expect(text()).not.toContain(link);
  await press(new RegExp(`^${words.link.copy}`));
  expect(text()).toContain(link);
  expect(text()).toContain(system.copyByHand);
});
