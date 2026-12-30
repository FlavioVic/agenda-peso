// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import type { NoticeView, PatientView, StaffGateway } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { notices as noticeWords } from "@/content/notices";
import { measures, patient as words } from "@/content/patients";
import { fail, ok } from "@/domain/result";
import { WeekScreen } from "@/features/staff/agenda";
import { NoticesScreen } from "@/features/staff/notices";
import { PatientScreen } from "@/features/staff/patients";
import { InviteBack } from "@/features/staff/patients/invite-back";
import { openClinic } from "../staff-agenda/clinic";
import { mount, NOW, settle } from "./render";

let gateway: StaffGateway;
beforeEach(async () => {
  window.history.replaceState(null, "");
  ({ gateway } = await openClinic(NOW));
});

const fileOf = async (name: string): Promise<PatientView> => {
  const [found] = await gateway.patients(name);
  return (await gateway.patient(found!.id))!;
};

test("ficha sem consulta: marcar abre a semana no encaixe com a pessoa escolhida, uma vez só", async () => {
  const joel = await fileOf("joel");
  const file = await mount(gateway, <PatientScreen initial={{ ...joel, next: null }} />);
  await file.press(new RegExp(words.book));

  const week = await gateway.week("2027-01-11");
  const arrived = await mount(gateway, <WeekScreen initial={week} />);
  await settle(50);
  expect(arrived.text()).toContain(agenda.fitIn.title);
  expect(arrived.text()).toContain(joel.name);
  expect(arrived.host.querySelector('input[type="search"]')).toBeNull();

  window.history.replaceState(null, "");
  const later = await mount(gateway, <WeekScreen initial={week} />);
  await settle(50);
  expect(later.text()).not.toContain(agenda.fitIn.title);
});

test("medidas: um Apagar só, na linha escolhida, e cada linha se escolhe pelo teclado", async () => {
  const { host } = await mount(gateway, <PatientScreen initial={await fileOf("joel")} />);
  const rows = () => [...host.querySelectorAll("tr")].filter((row) => row.querySelector("[aria-pressed]"));
  const offering = () => rows().filter((row) => row.textContent!.includes(measures.removeOpen));
  expect(rows().length).toBeGreaterThan(3);
  expect(offering()).toEqual([rows()[0]]);

  await act(async () => rows()[2]!.querySelector("button")!.click());
  expect(offering()).toEqual([rows()[2]]);
  expect(rows().every((row) => row.querySelector("button")!.tabIndex === 0)).toBe(true);
});

test("avisos: dispensar não muda a conta antes de gravar, e o que é para depois começa dobrado", async () => {
  const markNotice = vi.fn(async () => {});
  const queue = await gateway.notices();
  const due = queue.filter(({ urgency }) => urgency !== "later").length;
  const screenOf = (initial: NoticeView[]) => (
    <NoticesScreen initial={{ notices: initial, sending: { mode: "manual", sent: [] } }} />
  );
  const { text, press, host } = await mount({ ...gateway, markNotice }, screenOf(queue));
  const later = noticeWords.later(queue.length - due);
  const folded = [...host.querySelectorAll("button")].find(({ textContent }) => textContent!.includes(later))!;
  expect(folded.getAttribute("aria-expanded")).toBe("false");

  await press(new RegExp(noticeWords.dismiss));
  expect(markNotice).not.toHaveBeenCalled();
  expect(text()).toContain(noticeWords.dismissed);
  expect(text()).toContain(noticeWords.due(due));
});

describe("chamar de volta", () => {
  const opening = vi.spyOn(window, "open");
  afterEach(() => opening.mockReset());
  const person = { id: "lia", name: "Lia Moreira", calledOn: null };
  const message = { whatsappUrl: "https://wa.me/5511900000001?text=oi", text: "Oi, Lia." };

  it("abre o WhatsApp com a mensagem e anota que a conversa abriu", async () => {
    const tab = { opener: {}, location: { replace: vi.fn() }, close: vi.fn() };
    opening.mockReturnValue(tab as never);
    const { host, press } = await mount({ inviteBack: async () => ok(message) }, <InviteBack patient={person} />);
    await press(/Chamar/);
    expect(tab.location.replace).toHaveBeenCalledWith(message.whatsappUrl);
    expect(tab.opener).toBeNull();
    expect(host.textContent).toContain("Você abriu a conversa hoje");
  });

  it("com a aba barrada, a mensagem aparece para copiar, e ninguém diz que a conversa abriu", async () => {
    opening.mockReturnValue(null as never);
    const { host, press } = await mount({ inviteBack: async () => ok(message) }, <InviteBack patient={person} />);
    await press(/Chamar/);
    expect(host.textContent).toContain(message.text);
    expect(host.textContent).not.toContain("Você abriu a conversa");
  });

  it("quem já marcou não é chamado: a aba fecha, e a tela diz por quê", async () => {
    const tab = { close: vi.fn() };
    opening.mockReturnValue(tab as never);
    const { host, press } = await mount({ inviteBack: async () => fail("stale") }, <InviteBack patient={person} />);
    await press(/Chamar/);
    expect(tab.close).toHaveBeenCalledOnce();
    expect(host.querySelector('[role="alert"]')?.textContent).toBeTruthy();
  });
});
