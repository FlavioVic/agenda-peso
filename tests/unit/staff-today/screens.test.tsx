import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, test } from "vitest";
import type { Instant, StaffGateway, TodayView, VisitView } from "@/application/contracts";
import { patient } from "@/content/patients";
import { addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import { ClockProvider, GatewayProvider, NavigationProvider, paths, type Path } from "@/features/shell";
import { StaffShell } from "@/features/staff/shell";
import { sheetLight } from "@/features/staff/shell/daylight";
import { TodayScreen } from "@/features/staff/today";
import { freshness } from "@/features/staff/today/moment";
import { VisitScreen } from "@/features/staff/visit";
import { createClinic, plantClinic } from "@/fixtures";
import { createTestClock, createWorld } from "../application/world";
import { memoryBackend } from "../application/memory-world";

const at = (day: string, hours: number, minutes = 0) => instantOf({ day, start: hours * 60 + minutes });

/** O consultório fictício inteiro, pelos casos de uso de verdade. */
async function openClinic(now: Instant) {
  const clock = createTestClock();
  clock.set(now);
  const world = await createWorld(memoryBackend(clock), clock);
  await plantClinic(world.deps, createClinic(now));
  const { gateway } = await world.staff();
  return { clock, gateway };
}

function show(gateway: StaffGateway, now: Instant, path: Path, screen: ReactNode) {
  const nothing = () => {};
  const navigation = {
    path,
    href: (to: Path) => to,
    push: nothing,
    replace: nothing,
    back: nothing,
    refresh: nothing,
    prefetch: nothing,
  };
  return renderToStaticMarkup(
    <ClockProvider initial={now} read={() => Date.parse(now)}>
      <GatewayProvider gateways={{ staff: gateway }}>
        <NavigationProvider navigation={navigation}>
          <StaffShell dueNotices={2}>{screen}</StaffShell>
        </NavigationProvider>
      </GatewayProvider>
    </ClockProvider>,
  ).replaceAll("\u00a0", " ");
}

/** Só o que se lê, na ordem em que se lê. */
const read = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/** Retorno às 10h30, daqui a 40 minutos. */
const RETURN = at("2027-01-12", 9, 50);

describe("Hoje, antes de um retorno", () => {
  let today: TodayView;
  let gateway: StaffGateway;
  beforeAll(async () => {
    ({ gateway } = await openClinic(RETURN));
    today = await gateway.today();
  });
  const page = (now = RETURN) => show(gateway, now, paths.today, <TodayScreen initial={today} />);

  test("quem, a que horas e o maior cuidado vêm nessa ordem, antes de todo o resto", () => {
    const main = read(page().split("<main")[1]!);
    const { appointment, alerts } = today.next!;
    const order = [appointment.patient.name, "10h30", "em 40 min", alerts[0]!.title, "Abrir consulta", "Quem veio?"];
    const places = order.map((words) => main.indexOf(words));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(main).toMatch(/da anamnese de \d+ de \p{L}+/u);
  });

  test("resposta que falta só aparece, e só se pede, na primeira consulta", () => {
    const next = today.next!;
    const without = (kind: "first" | "return") => {
      const appointment = { ...next.appointment, kind, intake: "not_started" as const };
      const initial = { ...today, next: { ...next, appointment, alerts: [], alertCount: 0, alertsFrom: null } };
      return read(show(gateway, RETURN, paths.today, <TodayScreen initial={initial} />)).split("Quem veio?")[0]!;
    };
    expect(without("first")).toContain("Pedir as respostas");
    expect(without("return")).not.toMatch(/respostas|responder/);
  });

  test("a folha do dia está na luz da hora da próxima, e não na de agora", () => {
    const paper = (html: string) => /--paper:(rgb\([^)]+\))/.exec(html)?.[1];
    expect(paper(page())).toBe(sheetLight(today.next!.appointment.start).paper);
    expect(paper(page())).not.toBe(sheetLight(slotAt(RETURN).start).paper);
  });

  test("no minuto em que começa, o que é de saúde some, mesmo sem dado novo", () => {
    const start = addMinutes(RETURN, 40);
    const { age, goal, alerts, lastNote } = today.next!;
    const before = page(addMinutes(start, -1));
    const after = page(start);
    for (const secret of [`${age} anos`, goal!, alerts[0]!.title, alerts[0]!.detail, lastNote!]) {
      expect(before.toLowerCase()).toContain(secret.toLowerCase());
      expect(after.toLowerCase()).not.toContain(secret.toLowerCase());
    }
    expect(read(after)).toContain("Abrir consulta");
  });

  test("a tela pede dados novos quando a consulta começa, quando acaba e quando vira o dia", () => {
    const key = (minutes: number) => freshness(today, slotAt(addMinutes(RETURN, minutes)));
    expect(key(4)).toBe(key(0));
    expect(key(5)).not.toBe(key(4));
    expect(key(40)).not.toBe(key(39));
    expect(key(70)).not.toBe(key(69));
    expect(key(15 * 60)).not.toBe(key(0));
  });
});

test("fim do dia: a primeira do próximo dia, sem contar minutos", async () => {
  const now = at("2027-01-12", 21);
  const { gateway } = await openClinic(now);
  const text = read(show(gateway, now, paths.today, <TodayScreen initial={await gateway.today()} />));
  expect(text).toContain("amanhã");
  expect(text).not.toMatch(/em \d+ min/);
});

test("consultório vazio: diz que não há nada, e não quebra", async () => {
  const clock = createTestClock();
  const world = await createWorld(memoryBackend(clock), clock);
  const { gateway } = await world.staff();
  const text = read(show(gateway, clock.now(), paths.today, <TodayScreen initial={await gateway.today()} />));
  expect(text).toContain("Nenhuma consulta marcada daqui para a frente.");
  expect(text).toContain("Nenhuma consulta hoje.");
});

describe("a consulta aberta", () => {
  let gateway: StaffGateway;
  let clock: Awaited<ReturnType<typeof openClinic>>["clock"];
  let view: VisitView;
  beforeAll(async () => {
    ({ gateway, clock } = await openClinic(RETURN));
    view = (await gateway.visit((await gateway.today()).next!.appointment.id))!;
  });
  const page = (initial = view, now = clock.now()) =>
    read(show(gateway, now, paths.visit(initial.appointment.id), <VisitScreen initial={initial} />));

  test("retorno abre com a atenção, a folha, a última vez e as respostas antigas, nessa ordem", () => {
    const text = page().split("Conversar no WhatsApp")[1]!;
    const places = [
      "Atenção",
      "Anotações",
      view.previous!.note!,
      "Objetivo e recado",
      "Um dia comum",
      "Saúde",
      "Rotina",
      "Perguntar",
    ];
    const found = places.map((words) => text.indexOf(words));
    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  test("no retorno sem respostas novas, o PDF é o da última anamnese, com a data dela", () => {
    const { lastIntake } = view;
    expect(show(gateway, clock.now(), paths.today, <VisitScreen initial={view} />)).toContain(
      `href="${paths.intakePdf(lastIntake!.appointmentId)}"`,
    );
    expect(page()).toMatch(/Objetivo e recado ?, da anamnese de \d+ de \p{L}+/u);
  });

  test("o que se repetia vira uma linha, e a dúvida do link só aparece para quem está mandando", () => {
    const text = page();
    expect(text).toMatch(/Usa remédio ou suplemento: sim Glargina/);
    expect(text).toContain("58 anos, masculino");
    expect(text).toContain("cintura 102,5 cm");
    expect(text).toContain("Baixar PDF");
    expect(text).toContain("Mandar o link");
    expect(text).not.toContain("Mandou para a pessoa errada?");
  });

  test("quem disse que é a primeira e já tem ficha: o aviso vem junto do nome", () => {
    expect(page()).not.toContain(patient.duplicate);
    expect(page({ ...view, matchesFile: true })).toContain(patient.duplicate);
  });

  test("Veio, Faltou e retorno só aparecem quando a consulta começa", () => {
    expect(page()).not.toMatch(/Faltou|Marcar retorno|Anotar medidas/);
    expect(page(view, addMinutes(RETURN, 40))).toMatch(/Veio.*Faltou.*Marcar retorno/);
  });

  test("depois de Faltou, a ação que sobe é Remarcar; depois de Veio, Marcar retorno", () => {
    const withStatus = (status: "no_show" | "completed") =>
      page({ ...view, appointment: { ...view.appointment, status } }, addMinutes(RETURN, 45));
    expect(withStatus("no_show")).toMatch(/Faltou.*Oferecer outro horário.*Remarcar/);
    expect(withStatus("no_show")).not.toContain("Marcar retorno");
    expect(withStatus("completed")).toContain("Marcar retorno");
    expect(withStatus("completed")).not.toContain("Remarcar");
  });

  test("respostas travadas: a saída vem escrita", () => {
    expect(page({ ...view, answersLocked: true })).toContain("As respostas travaram. Mandar outro link");
  });
});

test("a moldura marca onde se está, e a consulta aberta não finge ser um dos lugares", async () => {
  const { gateway } = await openClinic(RETURN);
  const current = (path: Path) =>
    [...show(gateway, RETURN, path, null).matchAll(/aria-current="page"[^>]*><span[^>]*>([^<]+)/g)].map(
      ([, name]) => name,
    );
  expect(current(paths.today)).toEqual(["Hoje"]);
  expect(current(paths.patient("p1"))).toEqual(["Pacientes"]);
  expect(current(paths.settings)).toEqual(["Ajustes"]);
  expect(current(paths.visit("a1"))).toEqual([]);
});
