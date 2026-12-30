import { describe, expect, it } from "vitest";
import { markNotice, notices, prepareMessage } from "@/application/notices";
import type { AppointmentRecord } from "@/application/ports";
import { patientMessages } from "@/content/notices";
import { isDue } from "@/domain/notices/queue";
import type { PatientNoticeKind } from "@/domain/notices/types";
import type { VisitKind } from "@/domain/scheduling/types";
import { openOffice } from "./office";
import { at, LAST_FRIDAY, moment, MONDAY, TUESDAY } from "./sample";

const NOW = moment("2027-03-04", 10);
const slot = { day: MONDAY, start: at(10, 30) };

async function setUp(kind: VisitKind = "first") {
  const office = await openOffice(NOW);
  const visit = await office.book(slot, { kind });
  const prepare = async (notice: PatientNoticeKind, { id }: Pick<AppointmentRecord, "id"> = visit) => {
    const result = await prepareMessage(office.deps)(id, notice);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  };
  return { office, visit, prepare, queue: notices(office.deps), mark: markNotice(office.deps) };
}

const linkIn = (text: string) => /https:\/\/exemplo\.test\/c#([\w-]{43})/.exec(text)![1]!;

describe("preparar a mensagem", () => {
  it("usa o aviso que já está na fila e abre a conversa certa com o texto inteiro", async () => {
    const { visit, prepare, queue } = await setUp();
    const [waiting] = await queue();
    const message = await prepare("booked");
    expect(message.noticeId).toBe(waiting!.id);
    expect(message.whatsappUrl.startsWith(`https://wa.me/55${visit.patient.phone}?text=`)).toBe(true);
    expect(new URL(message.whatsappUrl).searchParams.get("text")).toBe(message.text);
    expect(message.text).toMatch(/Caio[\s\S]*Bernardo Vasconcelos[\s\S]*segunda, 15 de março, às 10h30/);
    expect(await queue()).toMatchObject([{ kind: "booked", status: "prepared" }, { kind: "reminder" }]);
  });

  it("sem aviso na fila, cria um; pedir de novo usa o mesmo; depois de enviado, cria outro", async () => {
    const { prepare, mark } = await setUp();
    const { noticeId } = await prepare("link");
    expect((await prepare("link")).noticeId).toBe(noticeId);
    await mark(noticeId, "sent");
    expect((await prepare("link")).noticeId).not.toBe(noticeId);
  });

  it("dois toques ao mesmo tempo dão o mesmo aviso", async () => {
    const { office, prepare } = await setUp();
    const [first, second] = await Promise.all([prepare("link"), prepare("link")]);
    expect(first!.noticeId).toBe(second!.noticeId);
    expect(Object.keys(await office.open()).filter((kind) => kind === "link")).toHaveLength(1);
  });

  it("soma um link que abre a consulta, sem derrubar o de antes, até 5", async () => {
    const { office, visit, prepare } = await setUp();
    const opens = async (text: string) => {
      const hash = await office.deps.tokens.hash(linkIn(text));
      return (await office.read(({ tokens }) => tokens.find(hash, NOW)))?.appointmentId === visit.id;
    };
    const texts: string[] = [];
    for (let i = 0; i < 6; i++) texts.push((await prepare("link")).text);
    expect(new Set(texts.map(linkIn)).size).toBe(6);
    expect(await Promise.all(texts.map(opens))).toEqual([false, true, true, true, true, true]);
  });

  it("às 7h40 e às 22h o botão funciona do mesmo jeito", async () => {
    const { office, prepare } = await setUp();
    for (const now of [moment("2027-03-05", 7, 40), moment("2027-03-05", 22)]) {
      office.at(now);
      expect((await prepare("booked")).text).toContain("segunda");
    }
  });

  it("recusa o que a consulta já desmente, sem deixar link nem aviso", async () => {
    const { office, visit } = await setUp();
    const prepare = prepareMessage(office.deps);
    expect(await prepare("nada", "booked")).toMatchObject({ ok: false, error: "not_found" });
    expect(await prepare(visit.id, "cancelled")).toMatchObject({ ok: false, error: "stale" });
    expect(await prepare(visit.id, "missed")).toMatchObject({ ok: false, error: "stale" });
    await office.setStatus(visit, "cancelled");
    expect(await prepare(visit.id, "reminder")).toMatchObject({ ok: false, error: "stale" });
    expect(await office.read(({ tokens }) => tokens.active(visit.id, NOW))).toEqual([]);
    expect(Object.keys(await office.open())).toEqual(["cancelled"]);
  });
});

describe("o texto é o de quem escreve as telas", () => {
  it("usa a frase de src/content, só com o primeiro nome", async () => {
    const { prepare } = await setUp();
    const { text } = await prepare("booked");
    const expected = patientMessages.booked({
      patientFirstName: "Caio",
      professionalName: "Bernardo Vasconcelos",
      day: MONDAY,
      start: at(10, 30),
      link: /https:\S+/.exec(text)![0],
      asksAnswers: true,
    });
    expect(text).toBe(expected);
  });
});

describe("as perguntas que faltam vão dentro da mensagem", () => {
  it("na primeira consulta, enquanto não vieram", async () => {
    const { office, visit, prepare } = await setUp();
    expect((await prepare("reminder")).text).toContain("responder às perguntas");
    await office.answer(visit);
    const answered = await prepare("reminder");
    expect(answered.text).not.toContain("pergunta");
    // Respondeu antes do lembrete: o lembrete da hora continua de pé.
    expect(await office.open()).toHaveProperty("reminder", moment(LAST_FRIDAY, 8));
  });

  it("em retorno, nunca", async () => {
    const { prepare } = await setUp("return");
    for (const kind of ["booked", "reminder", "link"] as const)
      expect((await prepare(kind)).text).not.toMatch(/pergunta|respo(sta|nda)/);
  });
});

describe("a tela de Avisos", () => {
  it("mostra a consulta e nada além do que a tela precisa", async () => {
    const { visit, queue } = await setUp();
    const { id, patient, kind, mode, day, start } = visit;
    expect((await queue())[0]).toEqual({
      id: expect.any(String),
      kind: "booked",
      isStuck: false,
      urgency: "today",
      dueAt: NOW,
      status: "pending",
      appointment: { id, patient, kind, mode, day, start },
    });
  });

  it("enviar uma mensagem encerra as que diriam o mesmo, e o lembrete futuro fica", async () => {
    const { office, prepare, mark, queue } = await setUp();
    await mark((await prepare("link")).noticeId, "sent");
    expect((await queue()).map(({ kind }) => kind)).toEqual(["reminder"]);
    office.at(moment(LAST_FRIDAY, 9));
    await mark((await prepare("reminder")).noticeId, "sent");
    expect(await queue()).toEqual([]);
  });

  it("dispensar tira da fila, e responder duas vezes ou tarde demais não faz nada", async () => {
    const { office, visit, prepare, mark, queue } = await setUp();
    const { noticeId } = await prepare("booked");
    await mark(noticeId, "dismissed");
    await mark(noticeId, "sent");
    await mark("nada", "sent");
    const status = () => office.read(async (repositories) => (await repositories.notices.find(noticeId))!.status);
    expect(await status()).toBe("dismissed");
    const reminder = (await queue())[0]!;
    await office.setStatus(visit, "cancelled");
    await mark(reminder.id, "sent");
    expect((await queue()).map(({ kind }) => kind)).toEqual(["cancelled"]);
  });

  it("o número do menu conta os atrasados e os de hoje", async () => {
    const { office, queue } = await setUp();
    const due = async () => (await queue()).filter(isDue).length;
    expect(await due()).toBe(1);
    office.at(moment(LAST_FRIDAY, 7, 30));
    expect(await due()).toBe(1);
    office.at(moment(TUESDAY, 9));
    expect(await due()).toBe(0);
  });
});

it("o que chega da rede com tipo ou estado inventado não mexe em nada", async () => {
  const { visit, queue, mark, office } = await setUp();
  const [waiting] = await queue();
  await mark(waiting!.id, "failed" as "sent");
  expect((await queue())[0]).toMatchObject({ id: waiting!.id, status: "pending" });
  expect(await prepareMessage(office.deps)(visit.id, "near_change" as "link")).toMatchObject({
    ok: false,
    error: "stale",
  });
  expect(await office.read(({ tokens }) => tokens.active(visit.id, NOW))).toEqual([]);
});
