import { beforeAll, describe, expect, test } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { security, settings } from "@/content/settings";
import { paths } from "@/features/shell";
import { WeekScreen } from "@/features/staff/agenda";
import { SettingsScreen } from "@/features/staff/settings";
import { openClinic, show } from "./clinic";

const NOW = "2027-01-12T12:10:00.000Z";
const MONDAY = "2027-01-11";
let gateway: StaffGateway;
beforeAll(async () => {
  ({ gateway } = await openClinic(NOW));
});

describe("Semana", () => {
  test("toda consulta da semana está na grade, com hora, nome e tipo para quem ouve", async () => {
    const week = await gateway.week(MONDAY);
    const { html } = show(gateway, NOW, paths.week, <WeekScreen initial={week} />);
    const visits = week.days.flatMap(({ items }) => items).filter(({ status }) => status !== "cancelled");
    expect(visits.length).toBeGreaterThan(5);
    for (const { id } of visits) expect(html).toContain(`data-cell="visit ${id}"`);
  });

  test("consulta sob bloqueio continua lá e diz que está dentro dele", async () => {
    const [visit] = (await gateway.week(MONDAY)).days[3]!.items;
    const { day, start, end, id } = visit!;
    const block = { fromDay: day, toDay: day, start, end, reason: "Curso", keepAppointments: true, idempotencyKey: id };
    expect((await gateway.createBlock(block)).ok).toBe(true);
    const { html } = show(gateway, NOW, paths.week, <WeekScreen initial={await gateway.week(MONDAY)} />);
    expect(html).toContain(`data-cell="visit ${id}"`);
    expect(html).toContain(agenda.insideBlock);
  });

  test("em toda consulta, o nome falado contém o que está escrito nela, na mesma ordem", async () => {
    const plain = (words: string) =>
      words
        .replace(/<[^>]+>|,/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
    const { html } = show(gateway, NOW, paths.week, <WeekScreen initial={await gateway.week(MONDAY)} />);
    const faces = [...html.matchAll(/<button data-cell="visit [^>]*aria-label="([^"]+)"[^>]*>(.*?)<\/button>/g)];
    expect(faces.length).toBeGreaterThan(5);
    for (const [, spoken, written] of faces) expect(plain(spoken!)).toContain(plain(written!));
  });
});

describe("Ajustes", () => {
  test("cada dia diz o horário fechado, sem precisar abrir", async () => {
    const initial = { settings: await gateway.settings(), security: await gateway.security() };
    const { text } = show(gateway, NOW, paths.settings, <SettingsScreen initial={initial} />);
    expect(text).toMatch(/Segunda 8h às 12h e 13h às 18h/);
    // Cinco dias já têm período e oferecem outro. Sábado e domingo não têm nenhum.
    expect(text.split(settings.hours.add)).toHaveLength(1 + 5);
    expect(text.split(settings.hours.openDay)).toHaveLength(1 + 2);
    expect(text).toContain(security.dataRequests);
    expect(text).toContain(security.sessions.current);
  });

  test("sem o código que a instalação exige, só a parte de ligar", () => {
    const { text } = show(gateway, NOW, paths.settings, <SettingsScreen initial={null} />);
    expect(text).toContain(security.totp.turnOn);
    expect(text).not.toContain(settings.hours.heading);
    expect(text).not.toContain(security.password.open);
  });
});
