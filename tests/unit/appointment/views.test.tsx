import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { PatientAppointment, PatientGateway } from "@/application/contracts";
import { AppointmentScreen, RescheduleScreen } from "@/features/appointment";
import { ClockProvider, GatewayProvider, NavigationProvider } from "@/features/shell";
import { StageRoot } from "@/features/stage";
import { appointment, online } from "./sample";

const CALM = "2026-12-20T14:00:00.000Z";
/** A primeira pintura não pode pedir nada: qualquer chamada quebra o teste. */
const patient = {} as PatientGateway;
const navigation = {
  path: "/consulta",
  href: (to: string) => to,
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

const html = (screen: React.ReactNode, now: string) =>
  renderToStaticMarkup(
    <ClockProvider initial={now}>
      <GatewayProvider gateways={{ patient }}>
        <NavigationProvider navigation={navigation}>
          <StageRoot>{screen}</StageRoot>
        </NavigationProvider>
      </GatewayProvider>
    </ClockProvider>,
  )
    .replaceAll("\u00a0", " ")
    .replaceAll("&amp;", "&");

const visit = (part: Partial<PatientAppointment> = {}, now = CALM) =>
  html(<AppointmentScreen initial={{ ...appointment, ...part }} />, now);

describe("sua consulta", () => {
  test("dia, hora, quanto falta, com quem, tipo e o endereço que abre o mapa", () => {
    const page = visit();
    for (const words of [
      "Quarta, 30 de dezembro, 11h",
      "Faltam 10 dias. Com Marina Lopes.",
      "Primeira consulta de Ana, presencial",
    ])
      expect(page).toContain(words);
    // Quem marcou para a mãe e para si precisa ver qual está cancelando.
    expect(page).toContain("Cancelar a consulta de Ana, quarta, 30 de dezembro, às 11h?");
    expect(page).toMatch(/href="https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Rua[^"]+"/);
  });

  test("o link da chamada não aparece antes da hora", () => {
    const early = html(<AppointmentScreen initial={online} />, "2026-12-30T13:44:00.000Z");
    expect(early).toContain("A chamada abre aqui 15 min antes.");
    expect(early).not.toContain("chamada.exemplo");
    const open = html(<AppointmentScreen initial={online} />, "2026-12-30T13:45:00.000Z");
    expect(open).toMatch(/href="https:\/\/chamada\.exemplo\.com\.br\/sala"[^>]*>[\s\S]*Entrar na chamada/);
  });

  test("fora do prazo, a conversa já diz que é para mudar", () => {
    const page = visit({}, "2026-12-29T20:00:00.000Z");
    expect(page).toContain("Está perto da hora.");
    expect(page).not.toContain("Mudar o horário");
    const [, text = ""] = /wa\.me\/5511900000000\?text=([^"]+)"/.exec(page) ?? [];
    expect(decodeURIComponent(text)).toBe("Oi! Preciso mudar a minha consulta de quarta, 30 de dezembro, às 11h.");
  });

  test("retorno: calendário primeiro, e uma pergunta só", () => {
    const page = visit({ kind: "return" });
    expect(page.lastIndexOf("Pôr no calendário")).toBeGreaterThan(page.indexOf("Mudou alguma coisa na sua saúde?"));
    expect(page).not.toContain("Responder agora");
  });

  test("falar com o consultório está em todos os estados", () => {
    const states: [Partial<PatientAppointment>, string][] = [
      [{}, CALM],
      [{}, "2026-12-29T20:00:00.000Z"],
      [{}, "2026-12-30T14:10:00.000Z"],
      [{}, "2026-12-30T16:00:00.000Z"],
      [{ status: "cancelled" }, CALM],
      [{ status: "cancelled", cancelledByPractice: true }, CALM],
    ];
    for (const [part, now] of states) expect(visit(part, now)).toContain("Falar com o consultório");
  });
});

describe("o que acabou", () => {
  test("já passou: a mesma tela para quem veio e para quem não veio", () => {
    const now = "2026-12-30T16:00:00.000Z";
    const page = visit({ status: "confirmed" }, now);
    expect(page).toContain("Essa consulta já passou. Quer marcar outra?");
    expect(visit({ status: "completed" }, now)).toBe(page);
    expect(visit({ status: "no_show" }, now)).toBe(page);
    expect(page).not.toMatch(/falt[ao]/i);
  });

  test("com algo combinado: diz que existe, e só mostra a quem digitou os 4 números", () => {
    // Acabou antes da hora, e ninguém tocou em "Veio": o que ficou combinado já vale.
    const during = "2026-12-30T14:30:00.000Z";
    const closed = visit({ agreement: { items: null } }, during);
    expect(closed).toContain("O que vocês combinaram");
    expect(closed).toContain("Na consulta de quarta, 30 de dezembro.");
    expect(closed).toContain("Ver os combinados");
    const items = ["Feijão todo dia no almoço", "Lanche das 16h na mochila"];
    const opened = visit({ status: "completed", agreement: { items } }, during);
    for (const item of items) expect(opened).toContain(`<li>${item}</li>`);
    expect(opened).not.toContain("Ver os combinados");
    expect(opened).toMatch(/href="\/marcar"[^>]*>[\s\S]*Marcar outra/);
  });

  test("cancelada por ela marca outra; pelo consultório, escolhe outra hora para a mesma", () => {
    expect(visit({ status: "cancelled" })).toMatch(/href="\/marcar"[^>]*>[\s\S]*Marcar outra/);
    const page = visit({ status: "cancelled", cancelledByPractice: true });
    expect(page).toContain("O consultório precisou cancelar");
    expect(page).toMatch(/href="\/consulta\/remarcar"[^>]*>[\s\S]*Escolher outro horário/);
  });

  test("sem link: não diz se ele está errado, vencido ou se existe consulta", () => {
    const page = html(<AppointmentScreen initial={null} />, CALM);
    expect(page).toContain("Abra pelo link que está no seu WhatsApp");
    expect(page).not.toMatch(/venc|errad|inválid/i);
  });
});

describe("mudar o horário", () => {
  const days = [{ day: "2026-12-30", starts: [480, 660] }];
  const screen = (part: Partial<PatientAppointment> = {}, now = CALM, offered = days) =>
    html(<RescheduleScreen initial={{ appointment: { ...appointment, ...part }, days: offered }} />, now);

  test("diz de onde sai, e não oferece a hora de agora", () => {
    const page = screen();
    expect(page).toContain("Por enquanto: quarta, 30 de dezembro, às 11h.");
    expect(page).toContain('value="480"');
    expect(page).not.toContain('value="660"');
  });

  test("cancelada pelo consultório: a hora antiga vale de novo, se estiver livre", () => {
    const page = screen({ status: "cancelled", cancelledByPractice: true });
    expect(page).toContain("Era quarta, 30 de dezembro, às 11h.");
    expect(page).toContain('value="660"');
  });

  test("sem vaga ou fora do prazo, a ação é a conversa", () => {
    expect(screen({}, CALM, [])).toMatch(/Sem outra vaga[\s\S]*Falar com o consultório/);
    expect(screen({}, "2026-12-29T20:00:00.000Z")).toMatch(/Está perto da hora[\s\S]*Falar com o consultório/);
  });
});
