import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Button, ButtonLink, ChooseMany, ChooseOne, Days, Hours, Rows, Screen } from "@/features/ui";

const html = (node: ReactNode) => renderToStaticMarkup(node).replaceAll("\u00a0", " ");
const count = (text: string, piece: string | RegExp) => text.match(new RegExp(piece, "g"))?.length ?? 0;
const nothing = () => {};
const FOODS = [
  { id: "milk", label: "Leite" },
  { id: "bread", label: "Pão", isOff: true },
];

describe("escolher", () => {
  test("uma só é grupo de rádio com nome, e as setas andam porque o nome é o mesmo", () => {
    const page = html(<ChooseOne legend="Leite ou pão?" options={FOODS} value="milk" onChange={nothing} />);
    expect(page).toMatch(/<fieldset[^>]*role="radiogroup"/);
    expect(page).toContain("Leite ou pão?</legend>");
    expect(count(page, 'type="radio"')).toBe(2);
    expect(new Set(page.match(/ name="[^"]+"/g)).size).toBe(1);
    expect(count(page, 'checked=""')).toBe(1);
    expect(count(page, 'disabled=""')).toBe(1);
  });

  test("problema de rádio é do grupo; de várias, de cada uma", () => {
    const problem = "Falta escolher.";
    const one = html(<ChooseOne legend="Uma" options={FOODS} value={null} onChange={nothing} problem={problem} />);
    expect(one).toMatch(/<fieldset[^>]*aria-invalid="true"[^>]*aria-describedby="([^"]+)"[\s\S]*<p id="\1"[^>]*>Falta/);
    expect(one).not.toMatch(/<input[^>]*aria-invalid/);
    const many = html(<ChooseMany legend="Várias" options={FOODS} values={[]} onToggle={nothing} problem={problem} />);
    expect(many).toMatch(/<fieldset[^>]*role="group"/);
    expect(many).not.toMatch(/<fieldset[^>]*aria-invalid/);
    expect(count(many, /<input[^>]*aria-invalid="true"/)).toBe(2);
  });
});

describe("dia e hora", () => {
  const days = [
    { day: "2027-01-29", isFree: true },
    { day: "2027-02-01", isFree: false },
  ];
  const strip = { legend: "Dia", earlier: "Dias antes", later: "Dias depois", onChange: nothing };

  test("dia é dito por extenso, sem vaga não se toca, e o mês aparece quando vira", () => {
    const page = html(<Days {...strip} days={days} value="2027-01-29" nameOf={({ day }) => `por extenso ${day}`} />);
    expect(page).toContain('aria-label="por extenso 2027-01-29"');
    expect(count(page, /<input[^>]*disabled=""/)).toBe(1);
    expect(count(page, ">fev<")).toBe(1);
    expect(page).not.toContain(">jan<");
  });

  test("poucas horas vêm sem período escrito; muitas, com ele", () => {
    const hours = (morning: number[], afternoon: number[]) => (
      <Hours
        legend="Hora"
        groups={[
          { label: "Manhã", starts: morning },
          { label: "Tarde", starts: afternoon },
          { label: "Noite", starts: [] },
        ]}
        value={540}
        onChange={nothing}
      />
    );
    expect(html(hours([540, 630], [840]))).not.toContain("Manhã");
    const many = html(hours([480, 510, 540, 570, 600], [840, 870, 900, 930]));
    expect(many).toContain("Manhã");
    expect(many).not.toContain("Noite");
    expect(new Set(many.match(/ name="[^"]+"/g)).size).toBe(1);
  });

  test("a hora que saiu continua no lugar, sem toque", () => {
    const groups = [{ label: "Tarde", starts: [930, 1050] }];
    const page = html(<Hours legend="Hora" groups={groups} taken={[930]} value={null} onChange={nothing} />);
    expect(page).toContain("15h30");
    expect(page).toMatch(/<input[^>]*disabled=""[^>]*value="930"/);
  });

  test("chegando, guarda o lugar e não oferece nada", () => {
    const page = html(<Hours legend="Hora" isLoading groups={[]} value={null} onChange={nothing} />);
    expect(page).toContain('aria-busy="true"');
    expect(page).not.toContain("<input");
  });
});

describe("botão", () => {
  test("desligado continua no caminho do teclado", () => {
    const page = html(<Button disabled>Marcar</Button>);
    expect(page).toContain('aria-disabled="true"');
    expect(page).not.toContain(" disabled=");
    expect(page).toContain('type="button"');
  });

  test("esperando, diz o que faz e guarda a largura", () => {
    const page = html(
      <Button waiting="Marcando" reserve={["Marcar terça"]}>
        Marcar terça
      </Button>,
    );
    expect(page).toContain('aria-busy="true"');
    expect(page).toContain("<span>Marcando</span>");
    expect(page).toMatch(/aria-hidden="true">Marcar terça</);
  });

  test("para fora é link de verdade", () => {
    expect(html(<ButtonLink href="tel:+551132654321">Ligar</ButtonLink>)).toMatch(/^<a [^>]*href="tel:/);
  });
});

test("a tela tem um título, uma região viva e um botão que envia", () => {
  const page = html(
    <Screen
      id="name"
      title="Quem vem?"
      hint="Como no documento."
      status="Salvo"
      onSubmit={nothing}
      action={<Button type="submit">Continuar</Button>}
    >
      <Rows label="Lista" isLoading={2} />
    </Screen>,
  );
  expect(count(page, "<h1")).toBe(1);
  expect(count(page, "<main")).toBe(1);
  expect(count(page, 'role="status"')).toBe(1);
  expect(count(page, "aria-live")).toBe(0);
  expect(page).toMatch(/<form[\s\S]*type="submit"[\s\S]*<\/form>/);
});
