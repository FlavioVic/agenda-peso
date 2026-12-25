import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { NavigationProvider } from "@/features/shell";
import { Screen } from "@/features/ui";
import { bookedView } from "@/features/booking/booked-view";
import { firstChoice, kindOf } from "@/features/booking/choice";
import { personView } from "@/features/booking/person-view";
import { type ScreenView, timeView } from "@/features/booking/time-view";
import type { Booking } from "@/features/booking/use-booking";
import { appointment, options } from "./sample";

const navigation = { path: "/", href: (to: string) => to, push: vi.fn(), replace: vi.fn() };
const html = (view: ScreenView) =>
  renderToStaticMarkup(
    <NavigationProvider navigation={{ ...navigation, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }}>
      <Screen id="teste" {...view} />
    </NavigationProvider>,
  ).replaceAll("\u00a0", " ");

const links = { own: "https://exemplo.com.br/c#abc", calendar: "/consulta/calendario" };
const booking = (part: Partial<Booking> = {}): Booking => ({
  step: "time",
  direction: "forward",
  go: vi.fn(),
  back: vi.fn(),
  options,
  offer: kindOf(options, "first"),
  choice: firstChoice(options),
  taken: [],
  person: { name: "Ana Souza", phone: "11912345678" },
  trouble: { status: null, person: {}, hours: null, mustTalk: false },
  isBooking: false,
  booked: null,
  take: { links, copy: null, fetchLinks: vi.fn(), copyLink: vi.fn() },
  change: vi.fn(),
  write: vi.fn(),
  book: vi.fn(),
  ...part,
});

describe("a hora", () => {
  test("diz com quem é e abre a conversa para quem precisa de hoje", () => {
    const page = html(timeView(booking()));
    expect(page).toContain("Marque sua consulta com Marina Lopes");
    expect(page).toContain("CRN-3 00000, São Paulo");
    expect(page).toMatch(/href="https:\/\/wa\.me\/5511900000000\?text=[^"]+"[^>]*>.*Precisa de hoje/);
    expect(page).toContain("Escolha uma hora");
  });

  test("com hora, a ação segue: só o botão que marca de verdade diz Marcar", () => {
    const choice = { ...firstChoice(options), start: 660 };
    const page = html(timeView(booking({ choice })));
    expect(page).toContain("Continuar");
    expect(page).not.toContain("Marcar quarta");
  });

  test("não pergunta o que só tem uma resposta", () => {
    expect(html(timeView(booking({ offer: kindOf(options, "return") })))).not.toContain("Presencial");
  });

  test("sem vaga, a ação é falar com o consultório; sem telefone, não há ação", () => {
    const offer = { ...kindOf(options, "first")!, days: [] };
    expect(html(timeView(booking({ offer })))).toMatch(/Sem vaga por aqui[\s\S]*Falar com o consultório/);
    const silent = html(timeView(booking({ offer, options: { ...options, practicePhone: null } })));
    expect(silent).not.toContain("wa.me");
  });
});

describe("quem vem", () => {
  const choice = { ...firstChoice(options), start: 660 };
  test("a escolha é o título, e o uso dos dados aparece antes do botão", () => {
    const page = html(personView(booking({ choice })));
    expect(page).toMatch(/<h1[^>]*>Quarta, 30 de dezembro, 11h<\/h1>/);
    expect(page.indexOf("Como usamos seus dados")).toBeLessThan(page.indexOf("Marcar quarta, 11h"));
    expect(page).toContain('value="11 91234-5678"');
  });

  test("tentativas demais: a frase, e a ação vira conversa", () => {
    const trouble = { status: "Não deu para marcar.", person: {}, hours: null, mustTalk: true };
    const page = html(personView(booking({ choice, trouble })));
    expect(page).toMatch(/role="status"[^>]*>Não deu para marcar\./);
    expect(page).toMatch(/href="https:\/\/wa\.me\/5511900000000"/);
    expect(page).not.toContain('type="submit"');
  });
});

describe("marcada", () => {
  const view = (part = {}, more: Partial<Booking> = {}) => html(bookedView(booking(more), { ...appointment, ...part }));

  test("o título diz dia, hora e resultado, de uma vez, para quem só ouve", () => {
    const title = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(view())?.[1]?.replace(/<[^>]+>/g, "");
    expect(title).toBe("Quarta, 30 de dezembro, 11h Está marcado. Não precisa confirmar.");
  });

  test("primeira consulta: responder é a ação, com quantas são, sobre o quê e que são opcionais", () => {
    expect(view()).toContain("11 perguntas sobre saúde e rotina. São opcionais.");
    expect(view({ mode: "online" })).toContain("12 perguntas sobre");
    expect(view()).toMatch(/href="\/anamnese"[^>]*>[\s\S]*Responder agora/);
  });

  test("retorno: a ação é o calendário, e as perguntas viram uma só", () => {
    const page = view({ kind: "return" });
    expect(page).toContain("Mudou alguma coisa na sua saúde?");
    expect(page).not.toContain("Responder agora");
    expect(page.lastIndexOf("Pôr no calendário")).toBeGreaterThan(page.indexOf("Mudou alguma coisa"));
  });

  test("o link vai para o WhatsApp de quem marcou", () => {
    const [, address = ""] = /href="(https:\/\/wa\.me\/5511912345678[^"]+)"/.exec(view()) ?? [];
    expect(decodeURIComponent(address)).toContain(links.own);
  });

  test("a rede caiu depois de marcar: a consulta aparece, e só o link se pede de novo", () => {
    const page = view({}, { take: { links: null, copy: null, fetchLinks: vi.fn(), copyLink: vi.fn() } });
    expect(page).toContain("Está marcado.");
    expect(page).toContain("Tentar de novo");
    expect(page).toContain("Responder agora");
  });

  test("o navegador não deixou copiar: o link aparece escrito", () => {
    const take = { links, copy: "by_hand" as const, fetchLinks: vi.fn(), copyLink: vi.fn() };
    expect(view({}, { take })).toContain(`>${links.own}<`);
  });
});
