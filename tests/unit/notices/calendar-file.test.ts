import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@/application/ports";
import { calendarFile } from "@/infrastructure/calendar";
import { readCalendar } from "./ics-validator";

const event: CalendarEvent = {
  id: "0f8fad5b-d9cb-469f-a165-70867728950e",
  sequence: 0,
  updatedAt: "2027-03-01T12:34:56.789Z",
  day: "2027-03-15",
  start: 630,
  end: 690,
  mode: "in_person",
  place: "Rua das Acácias, 120; sala 4 \\ fundos",
  cancelled: false,
};
const render = (change: Partial<CalendarEvent> = {}) => calendarFile.render({ ...event, ...change });
const read = (change?: Partial<CalendarEvent>) => readCalendar(render(change));

describe("arquivo de calendário", () => {
  it("mostra a consulta das 10h30 de São Paulo às 13h30 em UTC", () => {
    expect(read()).toMatchObject({
      start: "2027-03-15T13:30:00.000Z",
      end: "2027-03-15T14:30:00.000Z",
      stamp: "2027-03-01T12:34:56.000Z",
      status: "CONFIRMED",
      busy: true,
    });
  });

  it("escreve a hora do relógio da parede com o nome do fuso, para valer mesmo se o horário de verão voltar", () => {
    expect(render()).toContain("\r\nDTSTART;TZID=America/Sao_Paulo:20270315T103000\r\n");
  });

  it("a consulta que termina à meia-noite acaba no dia seguinte, inclusive no ano novo", () => {
    expect(read({ day: "2027-12-31", start: 1380, end: 1440 })).toMatchObject({
      start: "2028-01-01T02:00:00.000Z",
      end: "2028-01-01T03:00:00.000Z",
    });
  });

  it("remarcar mantém o evento e sobe a sequência", () => {
    const before = read();
    const after = read({ day: "2027-03-18", sequence: 1, updatedAt: "2027-03-02T09:00:00.000Z" });
    expect(after.uid).toBe(before.uid);
    expect(after.sequence).toBeGreaterThan(before.sequence);
    expect(after.stamp > before.stamp).toBe(true);
    expect(after.start).toBe("2027-03-18T13:30:00.000Z");
  });

  it("avisa 2 horas antes, e o cancelamento libera a hora e não avisa", () => {
    expect(read().alarms).toEqual(["-PT2H"]);
    const cancelled = read({ cancelled: true, sequence: 2 });
    expect(cancelled).toMatchObject({ uid: event.id, sequence: 2, status: "CANCELLED", busy: false, alarms: [] });
    expect(cancelled.summary).toBe("Consulta cancelada");
  });

  it("escapa vírgula, ponto e vírgula, barra e quebra de linha do endereço", () => {
    expect(read().location).toBe(event.place);
    expect(read({ place: "Rua A, 1\r\nSala 2\n3º andar" }).location).toBe("Rua A, 1\nSala 2\n3º andar");
  });

  it("não deixa o endereço abrir outra propriedade nem levar caractere de controle", () => {
    const calendar = read({ place: "Rua A\r\nATTENDEE:mailto:x@example.com\u0000\u0007" });
    expect(calendar.location).toBe("Rua A\nATTENDEE:mailto:x@example.com");
  });

  it.each([
    ["só acento", "ã".repeat(200)],
    ["emoji, que ocupa 4 bytes", "🏥".repeat(80)],
    ["mistura desencontrada", "aé🏥, ".repeat(60)],
  ])("dobra em 75 bytes sem partir letra: %s", (_, place) => expect(read({ place }).location).toBe(place));

  it("dobra certo para qualquer tamanho perto do limite", () => {
    for (let length = 50; length <= 230; length++) {
      const place = "é".repeat(length);
      expect(read({ place }).location).toBe(place);
    }
  });

  it("não diz que é nutrição, não descreve nada e pede para ficar privado na agenda de quem divide", () => {
    expect(read()).toMatchObject({ summary: "Consulta", description: null, visibility: "PRIVATE" });
    // PRODID diz que programa gerou o arquivo. Nenhum calendário mostra.
    const shown = render().replace(/PRODID:.*\r\n/, "");
    expect(shown).not.toMatch(/nutri|anamnese|peso|sa[uú]de|https?:|\/c#/i);
  });

  it("no on-line usa o endereço da chamada e, sem ele, diz que é on-line", () => {
    expect(read({ mode: "online", place: "https://meet.example.com/abc" }).location).toBe(
      "https://meet.example.com/abc",
    );
    expect(read({ mode: "online", place: null }).location).toBe("On-line");
    expect(read({ mode: "in_person", place: null }).location).toBeNull();
  });
});

describe("o validador recusa o que a RFC proíbe", () => {
  const broken: [string, (file: string) => string][] = [
    ["linha só com LF", (file) => file.replace("\r\n", "\n")],
    ["linha com mais de 75 bytes", (file) => file.replace(/\r\n /g, "")],
    ["última linha sem CRLF", (file) => file.trimEnd()],
    ["sem UID", (file) => file.replace(/UID:.*\r\n/, "")],
    ["dois DTSTART", (file) => file.replace(/(DTSTART;.*\r\n)/, "$1$1")],
    ["sem DTSTAMP", (file) => file.replace(/DTSTAMP:.*\r\n/, "")],
    ["fuso que não está no arquivo", (file) => file.replace("TZID:America/Sao_Paulo", "TZID:America/Recife")],
    ["hora sem fuso", (file) => file.replace("DTSTART;TZID=America/Sao_Paulo:", "DTSTART:")],
    ["fim antes do começo", (file) => file.replace(/(DTEND.*T)113000/, "$1093000")],
    ["data que não existe", (file) => file.replace(/(DTSTART.*:)20270315/, "$120270230")],
    ["vírgula sem escape", (file) => file.replace("\\,", ",")],
    ["alarme fora da consulta", (file) => file.replace(/(BEGIN:VALARM[\s\S]*END:VALARM\r\n)(END:VEVENT\r\n)/, "$2$1")],
    ["componente sem fim", (file) => file.replace("END:VEVENT\r\n", "")],
    ["propriedade inventada", (file) => file.replace("STATUS:", "SITUACAO:")],
  ];
  it.each(broken)("%s", (_, damage) => {
    const file = render({
      place: "Rua das Acácias, 120, sala 4, no fim do corredor, à direita de quem entra pelo portão",
    });
    expect(() => readCalendar(file)).not.toThrow();
    const damaged = damage(file);
    expect(damaged).not.toBe(file);
    expect(() => readCalendar(damaged)).toThrow();
  });
});
